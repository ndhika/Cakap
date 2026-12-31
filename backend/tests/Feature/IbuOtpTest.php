<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Services\MockWhatsappService;
use Carbon\Carbon;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Tests\TestCase;

class IbuOtpTest extends TestCase
{
    use RefreshDatabase;

    private string $registeredPhone = '081200000001';

    private string $unregisteredPhone = '089912345678';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        RateLimiter::clear('ibu_otp_request:' . sha1($this->registeredPhone));
        RateLimiter::clear('ibu_otp_request:' . sha1($this->unregisteredPhone));
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        RateLimiter::clear('ibu_otp_request:' . sha1($this->registeredPhone));
        RateLimiter::clear('ibu_otp_request:' . sha1($this->unregisteredPhone));
        parent::tearDown();
    }

    public function test_request_otp_is_identical_for_registered_and_unregistered_phones_and_never_exposes_otp(): void
    {
        $captured = [];

        $mockWa = $this->createMock(MockWhatsappService::class);
        $mockWa->expects($this->once())
            ->method('kirimOtp')
            ->willReturnCallback(function (string $telepon, string $kodeOtp) use (&$captured): void {
                $captured[] = ['telepon' => $telepon, 'otp' => $kodeOtp];
            });
        $this->app->instance(MockWhatsappService::class, $mockWa);

        $registeredResponse = $this->postJson('/api/ibu/otp/request', [
            'telepon' => $this->registeredPhone,
        ]);
        $unregisteredResponse = $this->postJson('/api/ibu/otp/request', [
            'telepon' => $this->unregisteredPhone,
        ]);

        $registeredResponse->assertOk()
            ->assertJsonPath('meta.success', true)
            ->assertJsonPath('meta.code', 'OTP_REQUEST_ACCEPTED');

        $unregisteredResponse->assertOk()
            ->assertJsonPath('meta.success', true)
            ->assertJsonPath('meta.code', 'OTP_REQUEST_ACCEPTED');

        // Meta code, message, dan data wajib identik (anti-enumerasi).
        $this->assertSame(
            $registeredResponse->json('meta.code'),
            $unregisteredResponse->json('meta.code')
        );
        $this->assertSame(
            $registeredResponse->json('meta.message'),
            $unregisteredResponse->json('meta.message')
        );
        $this->assertSame(
            $registeredResponse->json('data'),
            $unregisteredResponse->json('data')
        );

        // OTP hanya dikirim ke nomor terdaftar dan tepat 6 digit.
        $this->assertCount(1, $captured);
        $this->assertSame($this->registeredPhone, $captured[0]['telepon']);
        $this->assertMatchesRegularExpression('/^\d{6}$/', $captured[0]['otp']);

        // Kode OTP tidak boleh bocor di respons JSON.
        $this->assertStringNotContainsString($captured[0]['otp'], $registeredResponse->getContent() ?: '');
        $this->assertStringNotContainsString('otp_preview', $registeredResponse->getContent() ?: '');

        // Tersimpan sebagai hash (bukan plaintext) di tabel wali.
        $wali = DB::table('wali')
            ->where('telepon', $this->registeredPhone)
            ->first(['otp_hash', 'otp_kadaluarsa', 'otp_percobaan', 'otp_diminta_pada']);

        $this->assertNotNull($wali);
        $this->assertNotSame($captured[0]['otp'], $wali->otp_hash);
        $this->assertTrue(Hash::check($captured[0]['otp'], (string) $wali->otp_hash));
        $this->assertSame(0, (int) $wali->otp_percobaan);
        $this->assertNotNull($wali->otp_kadaluarsa);
        $this->assertNotNull($wali->otp_diminta_pada);
    }

    public function test_request_otp_rate_limited_after_3_requests_per_hour(): void
    {
        for ($i = 1; $i <= 3; $i++) {
            $this->postJson('/api/ibu/otp/request', [
                'telepon' => $this->registeredPhone,
            ])->assertOk()
                ->assertJsonPath('meta.code', 'OTP_REQUEST_ACCEPTED');
        }

        $this->postJson('/api/ibu/otp/request', [
            'telepon' => $this->registeredPhone,
        ])->assertStatus(429)
            ->assertJsonPath('meta.success', false)
            ->assertJsonPath('meta.code', 'OTP_RATE_LIMITED');
    }

    public function test_verify_otp_is_anti_enumeration_for_unregistered_wrong_and_expired(): void
    {
        $capturedOtp = $this->requestAndCaptureOtp($this->registeredPhone);
        $wrongOtp = $capturedOtp === '000000' ? '111111' : '000000';

        // 1. Nomor tidak terdaftar
        $unregResp = $this->postJson('/api/ibu/otp/verify', [
            'telepon' => $this->unregisteredPhone,
            'otp' => '123456',
        ])->assertStatus(401)
            ->assertJsonPath('meta.success', false)
            ->assertJsonPath('meta.code', 'OTP_INVALID_OR_EXPIRED');

        // 2. OTP salah (< batas lockout)
        $wrongResp = $this->postJson('/api/ibu/otp/verify', [
            'telepon' => $this->registeredPhone,
            'otp' => $wrongOtp,
        ])->assertStatus(401)
            ->assertJsonPath('meta.success', false)
            ->assertJsonPath('meta.code', 'OTP_INVALID_OR_EXPIRED');

        // 3. OTP kedaluwarsa (> 5 menit)
        Carbon::setTestNow(now()->addMinutes(5)->addSecond());
        $expiredResp = $this->postJson('/api/ibu/otp/verify', [
            'telepon' => $this->registeredPhone,
            'otp' => $capturedOtp,
        ])->assertStatus(401)
            ->assertJsonPath('meta.success', false)
            ->assertJsonPath('meta.code', 'OTP_INVALID_OR_EXPIRED');

        $this->assertSame($unregResp->json('meta.code'), $wrongResp->json('meta.code'));
        $this->assertSame($unregResp->json('meta.message'), $wrongResp->json('meta.message'));
        $this->assertSame($unregResp->json('meta.code'), $expiredResp->json('meta.code'));
        $this->assertSame($unregResp->json('meta.message'), $expiredResp->json('meta.message'));
    }

    public function test_verify_otp_locks_out_on_third_failed_attempt(): void
    {
        $capturedOtp = $this->requestAndCaptureOtp($this->registeredPhone);
        $wrongOtp = $capturedOtp === '000000' ? '111111' : '000000';

        // Gagal 1 & 2 -> 401
        $this->postJson('/api/ibu/otp/verify', [
            'telepon' => $this->registeredPhone,
            'otp' => $wrongOtp,
        ])->assertStatus(401)
            ->assertJsonPath('meta.code', 'OTP_INVALID_OR_EXPIRED');

        $this->postJson('/api/ibu/otp/verify', [
            'telepon' => $this->registeredPhone,
            'otp' => $wrongOtp,
        ])->assertStatus(401)
            ->assertJsonPath('meta.code', 'OTP_INVALID_OR_EXPIRED');

        // Gagal ke-3 -> 429 lockout
        $this->postJson('/api/ibu/otp/verify', [
            'telepon' => $this->registeredPhone,
            'otp' => $wrongOtp,
        ])->assertStatus(429)
            ->assertJsonPath('meta.code', 'OTP_RATE_LIMITED');

        $this->assertSame(
            3,
            (int) DB::table('wali')->where('telepon', $this->registeredPhone)->value('otp_percobaan')
        );

        // OTP benar pun tetap ditolak 429 selama terkunci sebelum meminta OTP baru.
        $this->postJson('/api/ibu/otp/verify', [
            'telepon' => $this->registeredPhone,
            'otp' => $capturedOtp,
        ])->assertStatus(429)
            ->assertJsonPath('meta.code', 'OTP_RATE_LIMITED');
    }

    public function test_verify_otp_happy_path_scopes_strictly_to_wali_has_kms_curve_zero_nik_and_prevents_replay(): void
    {
        $capturedOtp = $this->requestAndCaptureOtp($this->registeredPhone);

        $response = $this->postJson('/api/ibu/otp/verify', [
            'telepon' => $this->registeredPhone,
            'otp' => $capturedOtp,
        ]);

        $response->assertOk()
            ->assertJsonPath('meta.success', true)
            ->assertJsonPath('meta.code', 'OTP_VERIFIED_SUCCESS')
            ->assertJsonPath('data.disclaimer.code', 'NON_DIAGNOSIS_NOTICE')
            ->assertJsonPath('data.wali.nama', 'Siti Aminah');

        // Isolasi ketat: hanya 2 anak milik Siti Aminah (Bima Pratama & Kayla Salsabila).
        $anak = $response->json('data.anak');
        $this->assertIsArray($anak);
        $this->assertCount(2, $anak);

        $namaAnak = collect($anak)->pluck('nama')->sort()->values()->all();
        $this->assertSame(['Bima Pratama', 'Kayla Salsabila'], $namaAnak);
        $this->assertNotContains('Nadia Putri', $namaAnak);
        $this->assertNotContains('Bagas Saputra', $namaAnak);

        // Struktur kurva_bbu & riwayat kompatibel dengan KmsChart.jsx.
        $firstChild = $anak[0];
        $this->assertNotEmpty($firstChild['kurva_bbu']);
        $this->assertArrayHasKey('umur_bulan', $firstChild['kurva_bbu'][0]);
        $this->assertArrayHasKey('sd_plus1', $firstChild['kurva_bbu'][0]);
        $this->assertArrayHasKey('median', $firstChild['kurva_bbu'][0]);
        $this->assertArrayHasKey('sd_min2', $firstChild['kurva_bbu'][0]);
        $this->assertArrayHasKey('sd_min3', $firstChild['kurva_bbu'][0]);

        $this->assertNotEmpty($firstChild['riwayat']);
        $this->assertArrayHasKey('umur_bulan', $firstChild['riwayat'][0]);
        $this->assertArrayHasKey('berat_kg', $firstChild['riwayat'][0]);
        $this->assertArrayHasKey('tanggal_timbang', $firstChild['riwayat'][0]);
        $this->assertArrayHasKey('naik_tidak', $firstChild['riwayat'][0]);

        $this->assertArrayHasKey('ringkasan_awam', $firstChild);
        $this->assertArrayHasKey('status_label', $firstChild['ringkasan_awam']);
        $this->assertArrayHasKey('penjelasan', $firstChild['ringkasan_awam']);

        // Zero NIK leak (termasuk NIK plaintext seeder Siti Aminah).
        $rawContent = $response->getContent() ?: '';
        $this->assertStringNotContainsString('nik_terenkripsi', $rawContent);
        $this->assertStringNotContainsString('3374000000000001', $rawContent);

        // Replay protection: OTP yang sama tidak bisa dipakai ulang.
        $this->postJson('/api/ibu/otp/verify', [
            'telepon' => $this->registeredPhone,
            'otp' => $capturedOtp,
        ])->assertStatus(401)
            ->assertJsonPath('meta.code', 'OTP_INVALID_OR_EXPIRED');
    }

    private function requestAndCaptureOtp(string $telepon): string
    {
        $capturedOtp = '';

        $mockWa = $this->createMock(MockWhatsappService::class);
        $mockWa->expects($this->once())
            ->method('kirimOtp')
            ->willReturnCallback(function (string $tel, string $otp) use (&$capturedOtp): void {
                $capturedOtp = $otp;
            });
        $this->app->instance(MockWhatsappService::class, $mockWa);

        $this->postJson('/api/ibu/otp/request', [
            'telepon' => $telepon,
        ])->assertOk()
            ->assertJsonPath('meta.code', 'OTP_REQUEST_ACCEPTED');

        $this->assertMatchesRegularExpression('/^\d{6}$/', $capturedOtp);

        return $capturedOtp;
    }
}

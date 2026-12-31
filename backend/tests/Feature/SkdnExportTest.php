<?php

namespace Tests\Feature;

use App\Modules\Auth\Models\Pengguna;
use App\Modules\Skdn\Services\SkdnCalculator;
use Carbon\CarbonImmutable;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SkdnExportTest extends TestCase
{
    use RefreshDatabase;

    private string $currentPeriode;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        $this->currentPeriode = CarbonImmutable::now('Asia/Jakarta')->format('Y-m');
    }

    public function test_skdn_calculator_matches_manual_counts_on_seeded_22_balita(): void
    {
        /** @var SkdnCalculator $calculator */
        $calculator = app(SkdnCalculator::class);

        $pos1 = $calculator->hitungUntukPosyandu(1, $this->currentPeriode);
        $pos2 = $calculator->hitungUntukPosyandu(2, $this->currentPeriode);
        $gabungan = $calculator->gabungkan([$pos1, $pos2], $this->currentPeriode);

        // Verifikasi manual terhadap isi DatabaseSeeder (>= 20 balita, tepatnya 22: 14 di posyandu 1 & 8 di posyandu 2)
        $endOfMonth = $calculator->endOfMonthIso($this->currentPeriode);
        $startOfMonth = "{$this->currentPeriode}-01";

        foreach ([1 => $pos1, 2 => $pos2] as $pid => $result) {
            $balitaRows = DB::table('balita')->where('posyandu_id', $pid)->get();
            $expectedS = $balitaRows->count();
            $expectedK = $balitaRows->where('punya_kms', true)->count();

            $latestPerBalita = DB::table('penimbangan as p')
                ->join('status_gizi as sg', 'sg.penimbangan_id', '=', 'p.penimbangan_id')
                ->whereIn('p.balita_id', $balitaRows->pluck('balita_id'))
                ->whereBetween('p.tanggal_timbang', [$startOfMonth, $endOfMonth])
                ->orderBy('p.tanggal_timbang')
                ->orderBy('p.dibuat_pada')
                ->orderBy('p.penimbangan_id')
                ->get(['p.balita_id', 'sg.naik_tidak'])
                ->keyBy('balita_id');

            $expectedD = $latestPerBalita->count();
            $expectedN = $latestPerBalita->where('naik_tidak', 'N')->count();
            $expectedDs = $expectedS > 0 ? round(($expectedD / $expectedS) * 100, 1) : 0.0;
            $expectedNd = $expectedD > 0 ? round(($expectedN / $expectedD) * 100, 1) : 0.0;

            $this->assertSame($expectedS, $result['s']);
            $this->assertSame($expectedK, $result['k']);
            $this->assertSame($expectedD, $result['d']);
            $this->assertSame($expectedN, $result['n']);
            $this->assertSame($expectedDs, $result['ds_persen']);
            $this->assertSame($expectedNd, $result['nd_persen']);
        }

        $this->assertSame(22, $gabungan['s']);
        $this->assertSame(20, $gabungan['k']);
    }

    public function test_skdn_calculator_prevents_division_by_zero_and_excludes_over_60_months(): void
    {
        $bidan = Pengguna::where('username', 'bidan01')->firstOrFail();

        $emptyPosyanduId = DB::table('posyandu')->insertGetId([
            'nama' => 'Posyandu Kosong 03',
            'desa' => 'Desa Sukamaju',
            'rw' => 'RW 03',
            'bidan_pembina_id' => $bidan->pengguna_id,
        ]);

        /** @var SkdnCalculator $calculator */
        $calculator = app(SkdnCalculator::class);

        // S = 0 -> D/S = 0.0, N/D = 0.0 tanpa division by zero
        $emptyRes = $calculator->hitungUntukPosyandu($emptyPosyanduId, $this->currentPeriode);
        $this->assertSame(0, $emptyRes['s']);
        $this->assertSame(0, $emptyRes['d']);
        $this->assertSame(0.0, $emptyRes['ds_persen']);
        $this->assertSame(0.0, $emptyRes['nd_persen']);

        // Tambahkan 1 anak berumur 65 bulan -> tidak dihitung dalam S
        $waliId = (string) DB::table('wali')->value('wali_id');
        DB::table('balita')->insert([
            'balita_id' => '550e8400-e29b-41d4-a716-000000009901',
            'nama' => 'Anak Usia 65 Bulan',
            'tanggal_lahir' => CarbonImmutable::now('Asia/Jakarta')->subMonths(65)->format('Y-m-d'),
            'jenis_kelamin' => 'L',
            'posyandu_id' => $emptyPosyanduId,
            'wali_id' => $waliId,
            'punya_kms' => true,
            'dibuat_pada' => now()->toIso8601String(),
        ]);

        $afterOverAge = $calculator->hitungUntukPosyandu($emptyPosyanduId, $this->currentPeriode);
        $this->assertSame(0, $afterOverAge['s']);
    }

    public function test_kader_can_export_skdn_records_audit_without_nik_or_balita_names_and_clears_reminder_state(): void
    {
        $kader = Pengguna::where('username', 'kader01')->firstOrFail();
        $token = $kader->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;

        // Sebelum ekspor: sudah_diekspor = false
        $before = $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson("/api/skdn?periode={$this->currentPeriode}");

        $before->assertStatus(200)
            ->assertJsonPath('meta.code', 'SKDN_SUMMARY_LOADED')
            ->assertJsonPath('data.sudah_diekspor', false);

        // Ekspor PDF -> mencatat audit ekspor_rekap_skdn dan mengembalikan meta baku
        $exportRes = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/skdn/export', [
                'periode' => $this->currentPeriode,
                'format' => 'pdf',
            ]);

        $exportRes->assertStatus(200)
            ->assertJson([
                'meta' => [
                    'success' => true,
                    'http_status' => 200,
                    'code' => 'SKDN_EXPORTED',
                    'message' => 'Rekap agregat bulanan SKDN berhasil diekspor dan dicatat pada jejak audit.',
                ],
                'data' => [
                    'periode' => $this->currentPeriode,
                    'format' => 'pdf',
                    'posyandu_id' => 1,
                ],
            ]);

        // Pastikan 0 NIK & 0 nama balita BGM/bermasalah di respons JSON maupun detail jejak_audit
        $rawJson = $exportRes->getContent();
        $this->assertStringNotContainsString('3374000000000001', $rawJson);
        $this->assertStringNotContainsString('Nadia Putri', $rawJson);
        $this->assertStringNotContainsString('Bima Pratama', $rawJson);

        $audit = DB::table('jejak_audit')
            ->where('jenis_aksi', 'ekspor_rekap_skdn')
            ->where('pengguna_id', $kader->pengguna_id)
            ->first();

        $this->assertNotNull($audit);
        $this->assertSame("1:{$this->currentPeriode}", $audit->objek_id);
        $this->assertStringNotContainsString('3374000000000001', (string) $audit->detail);
        $this->assertStringNotContainsString('Nadia Putri', (string) $audit->detail);

        // Setelah ekspor: GET /api/skdn melaporkan sudah_diekspor = true
        $after = $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson("/api/skdn?periode={$this->currentPeriode}");

        $after->assertStatus(200)
            ->assertJsonPath('data.sudah_diekspor', true);
    }

    public function test_kader_cannot_access_or_export_other_posyandu_and_bidan_can_export_all_binaan(): void
    {
        $kader1 = Pengguna::where('username', 'kader01')->firstOrFail();
        $kader1Token = $kader1->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;

        // Anti-IDOR: kader01 (posyandu 1) mencoba ekspor posyandu 2 -> 403
        $this->withHeader('Authorization', "Bearer {$kader1Token}")
            ->postJson('/api/skdn/export', [
                'periode' => $this->currentPeriode,
                'format' => 'xlsx',
                'posyandu_id' => 2,
            ])->assertStatus(403)
            ->assertJson(['meta' => ['code' => 'FORBIDDEN_ACCESS']]);

        // Bidan dapat melihat dan mengekspor seluruh posyandu binaannya
        $bidan = Pengguna::where('username', 'bidan01')->firstOrFail();
        $bidanToken = $bidan->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;

        $this->app['auth']->forgetGuards();
        $bidanRes = $this->withHeader('Authorization', "Bearer {$bidanToken}")
            ->postJson('/api/skdn/export', [
                'periode' => $this->currentPeriode,
                'format' => 'xlsx',
            ]);

        $bidanRes->assertStatus(200)
            ->assertJsonPath('meta.code', 'SKDN_EXPORTED')
            ->assertJsonPath('data.ringkasan.s', 22)
            ->assertJsonCount(2, 'data.posyandu');

        // Peran ibu ditolak 403
        $ibu = Pengguna::create([
            'username' => 'ibu_skdn_test',
            'password_hash' => Hash::make('Password123!'),
            'nama' => 'Ibu Uji SKDN',
            'peran' => 'ibu',
            'posyandu_id' => null,
            'aktif' => true,
        ]);
        $ibuToken = $ibu->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$ibuToken}")
            ->postJson('/api/skdn/export', [
                'periode' => $this->currentPeriode,
                'format' => 'pdf',
            ])->assertStatus(403)
            ->assertJson(['meta' => ['code' => 'FORBIDDEN_ACCESS']]);
    }
}

<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Modules\Auth\Models\Pengguna;
use App\Services\MockWhatsappService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RujukanShareTest extends TestCase
{
    use RefreshDatabase;

    private function seedRujukanFixture(?string $teleponWali = '081234567890'): array
    {
        $posyanduId = DB::table('posyandu')->insertGetId([
            'nama' => 'Posyandu Melati 1',
            'desa' => 'Mulyoharjo',
            'rw' => '01',
        ]);

        $kader = Pengguna::query()->create([
            'posyandu_id' => $posyanduId,
            'nama' => 'Kader Uji',
            'username' => 'kader_uji',
            'password_hash' => Hash::make('rahasia123'),
            'peran' => 'kader',
            'aktif' => true,
        ]);

        $bidan = Pengguna::query()->create([
            'posyandu_id' => $posyanduId,
            'nama' => 'Bidan Uji',
            'username' => 'bidan_uji',
            'password_hash' => Hash::make('rahasia123'),
            'peran' => 'bidan',
            'aktif' => true,
        ]);

        $nikAsli = '3374011203240001';
        $waliId = (string) Str::uuid();
        DB::table('wali')->insert([
            'wali_id' => $waliId,
            'nama' => 'Siti Aminah',
            'telepon' => $teleponWali,
            'nik_terenkripsi' => encrypt($nikAsli),
            'hubungan' => 'Ibu',
        ]);

        $balitaId = (string) Str::uuid();
        $namaLengkap = 'Bima Pratama Putra';
        DB::table('balita')->insert([
            'balita_id' => $balitaId,
            'posyandu_id' => $posyanduId,
            'wali_id' => $waliId,
            'nama' => $namaLengkap,
            'jenis_kelamin' => 'L',
            'tanggal_lahir' => '2025-10-01',
            'punya_kms' => true,
            'dibuat_pada' => now()->toIso8601String(),
        ]);

        $penimbanganId = (string) Str::uuid();
        DB::table('penimbangan')->insert([
            'penimbangan_id' => $penimbanganId,
            'balita_id' => $balitaId,
            'dicatat_oleh' => $kader->pengguna_id,
            'tanggal_timbang' => '2026-12-30',
            'umur_bulan' => 14,
            'berat_kg' => 8.20,
            'tinggi_cm' => 74.50,
            'posisi_ukur' => 'berbaring',
            'dibuat_pada' => now()->toIso8601String(),
            'diterima_server_pada' => now()->toIso8601String(),
        ]);

        $rujukanId = (string) Str::uuid();
        DB::table('rujukan')->insert([
            'rujukan_id' => $rujukanId,
            'kode_tiket' => 'TKT-7F3A12',
            'balita_id' => $balitaId,
            'penimbangan_id' => $penimbanganId,
            'alasan' => '2T (Tidak Naik 2 Bulan Berturut-turut)',
            'status' => 'terbit',
            'status_kirim' => 'belum',
            'dikirim_pada' => null,
            'diterbitkan_oleh' => $kader->pengguna_id,
            'diterbitkan_pada' => now()->toIso8601String(),
        ]);

        return [
            'kader' => $kader,
            'bidan' => $bidan,
            'rujukan_id' => $rujukanId,
            'nik_asli' => $nikAsli,
            'nama_lengkap' => $namaLengkap,
        ];
    }

    public function test_helper_inisial_nama_maks_3_huruf_kapital(): void
    {
        $this->assertSame('BP', MockWhatsappService::inisialNama('Bima Pratama'));
        $this->assertSame('BPP', MockWhatsappService::inisialNama('bima pratama putra wijaya'));
    }

    public function test_kader_share_wa_sukses_dan_bebas_pii(): void
    {
        $fx = $this->seedRujukanFixture();
        Sanctum::actingAs($fx['kader']);

        $res = $this->postJson("/api/rujukan/{$fx['rujukan_id']}/share", [
            'metode' => 'wa',
        ]);

        $res->assertOk()
            ->assertJsonPath('meta.code', 'REFERRAL_SHARED_WA')
            ->assertJsonPath('data.status_kirim', 'terkirim')
            ->assertJsonPath('data.qr_payload.kode_tiket', 'TKT-7F3A12')
            ->assertJsonPath('data.qr_payload.inisial', 'BPP')
            ->assertJsonPath('data.qr_payload.umur_bulan', 14);

        $raw = (string) $res->getContent();
        $this->assertStringNotContainsString($fx['nik_asli'], $raw);
        $this->assertStringNotContainsString($fx['nama_lengkap'], $raw);

        $row = DB::table('rujukan')->where('rujukan_id', $fx['rujukan_id'])->first();
        $this->assertSame('terkirim', $row->status_kirim);
        $this->assertNotNull($row->dikirim_pada);
    }

    public function test_share_wa_tanpa_nomor_fallback_qr_luring_dan_tiket_tetap_ada(): void
    {
        $fx = $this->seedRujukanFixture(null);
        Sanctum::actingAs($fx['kader']);

        $res = $this->postJson("/api/rujukan/{$fx['rujukan_id']}/share", [
            'metode' => 'wa',
        ]);

        $res->assertOk()
            ->assertJsonPath('meta.code', 'REFERRAL_WA_FALLBACK_QR')
            ->assertJsonPath('data.status_kirim', 'qr_luring');

        $this->assertDatabaseHas('rujukan', [
            'rujukan_id' => $fx['rujukan_id'],
            'status_kirim' => 'qr_luring',
        ]);
    }

    public function test_share_wa_simulasi_gagal_mencatat_gagal_dan_tiket_tetap_ada(): void
    {
        $fx = $this->seedRujukanFixture();
        Sanctum::actingAs($fx['kader']);

        $res = $this->postJson("/api/rujukan/{$fx['rujukan_id']}/share", [
            'metode' => 'wa',
            'simulasi_gagal' => true,
        ]);

        $res->assertOk()
            ->assertJsonPath('meta.code', 'REFERRAL_WA_FALLBACK_QR')
            ->assertJsonPath('data.status_kirim', 'gagal');

        $this->assertDatabaseHas('rujukan', [
            'rujukan_id' => $fx['rujukan_id'],
            'status_kirim' => 'gagal',
        ]);
    }

    public function test_share_qr_luring_mencatat_status_kirim(): void
    {
        $fx = $this->seedRujukanFixture();
        Sanctum::actingAs($fx['kader']);

        $res = $this->postJson("/api/rujukan/{$fx['rujukan_id']}/share", [
            'metode' => 'qr_luring',
        ]);

        $res->assertOk()
            ->assertJsonPath('meta.code', 'REFERRAL_SHARED_QR')
            ->assertJsonPath('data.status_kirim', 'qr_luring');

        $this->assertDatabaseHas('rujukan', [
            'rujukan_id' => $fx['rujukan_id'],
            'status_kirim' => 'qr_luring',
        ]);
    }

    public function test_bidan_ditolak_403_untuk_endpoint_share_kader(): void
    {
        $fx = $this->seedRujukanFixture();
        Sanctum::actingAs($fx['bidan']);

        $res = $this->postJson("/api/rujukan/{$fx['rujukan_id']}/share", [
            'metode' => 'wa',
        ]);

        $res->assertForbidden();
    }
}
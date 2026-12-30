<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Modules\Auth\Models\Pengguna;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RiwayatBalitaTest extends TestCase
{
    use RefreshDatabase;

    private function seedFixture(): array
    {
        $posyanduA = DB::table('posyandu')->insertGetId([
            'nama' => 'Posyandu Melati 01',
            'desa' => 'Desa Melati',
        ]);
        $posyanduB = DB::table('posyandu')->insertGetId([
            'nama' => 'Posyandu Mawar 02',
            'desa' => 'Desa Mawar',
        ]);

        $kaderA = Pengguna::create([
            'nama' => 'Kader Melati',
            'username' => 'kader_melati',
            'password_hash' => bcrypt('password123'),
            'peran' => 'kader',
            'posyandu_id' => $posyanduA,
            'aktif' => true,
        ]);
        $kaderB = Pengguna::create([
            'nama' => 'Kader Mawar',
            'username' => 'kader_mawar',
            'password_hash' => bcrypt('password123'),
            'peran' => 'kader',
            'posyandu_id' => $posyanduB,
            'aktif' => true,
        ]);

        $waliId = (string) Str::uuid();
        DB::table('wali')->insert([
            'wali_id' => $waliId,
            'nama' => 'Wali Uji',
            'telepon' => '081234567890',
        ]);

        $balitaId = (string) Str::uuid();
        DB::table('balita')->insert([
            'balita_id' => $balitaId,
            'nama' => 'Bima Pratama',
            'tanggal_lahir' => '2025-10-30',
            'jenis_kelamin' => 'L',
            'posyandu_id' => $posyanduA,
            'wali_id' => $waliId,
            'punya_kms' => true,
            'dibuat_pada' => now()->toIso8601String(),
        ]);

        $t1 = (string) Str::uuid();
        $t2 = (string) Str::uuid();
        DB::table('penimbangan')->insert([
            [
                'penimbangan_id' => $t1,
                'balita_id' => $balitaId,
                'tanggal_timbang' => '2026-10-30',
                'berat_kg' => 8.50,
                'tinggi_cm' => 73.00,
                'posisi_ukur' => 'berbaring',
                'umur_bulan' => 12,
                'dicatat_oleh' => $kaderA->pengguna_id,
                'dibuat_pada' => '2026-10-30T08:00:00Z',
                'diterima_server_pada' => '2026-10-30T08:01:00Z',
            ],
            [
                'penimbangan_id' => $t2,
                'balita_id' => $balitaId,
                'tanggal_timbang' => '2026-12-30',
                'berat_kg' => 9.10,
                'tinggi_cm' => 75.00,
                'posisi_ukur' => 'berbaring',
                'umur_bulan' => 14,
                'dicatat_oleh' => $kaderA->pengguna_id,
                'dibuat_pada' => '2026-12-30T08:00:00Z',
                'diterima_server_pada' => '2026-12-30T08:01:00Z',
            ],
        ]);

        DB::table('status_gizi')->insert([
            [
                'penimbangan_id' => $t1,
                'z_bbu' => -0.80,
                'z_tbu' => -0.50,
                'z_bbtb' => -0.60,
                'kategori_bbu' => 'Normal',
                'kategori_tbu' => 'Normal',
                'kategori_bbtb' => 'Gizi baik',
                'naik_tidak' => 'BELUM',
                'dua_t' => false,
                'bgm' => false,
                'perlu_rujukan' => false,
                'alasan_rujukan' => null,
                'versi_standar' => 'PMK-2-2020',
            ],
            [
                'penimbangan_id' => $t2,
                'z_bbu' => -0.45,
                'z_tbu' => -0.40,
                'z_bbtb' => -0.30,
                'kategori_bbu' => 'Normal',
                'kategori_tbu' => 'Normal',
                'kategori_bbtb' => 'Gizi baik',
                'naik_tidak' => 'N',
                'dua_t' => false,
                'bgm' => false,
                'perlu_rujukan' => false,
                'alasan_rujukan' => null,
                'versi_standar' => 'PMK-2-2020',
            ],
        ]);

        DB::table('standar_antropometri')->insert([
            [
                'indeks' => 'BB_U',
                'jenis_kelamin' => 'L',
                'nilai_acuan' => 12.0,
                'sd_min3' => 6.900,
                'sd_min2' => 7.700,
                'sd_min1' => 8.600,
                'median' => 9.600,
                'sd_plus1' => 10.800,
                'sd_plus2' => 12.000,
                'sd_plus3' => 13.300,
                'kbm_gram' => 300,
                'versi' => 'PMK-2-2020',
            ],
            [
                'indeks' => 'BB_U',
                'jenis_kelamin' => 'L',
                'nilai_acuan' => 14.0,
                'sd_min3' => 7.200,
                'sd_min2' => 8.100,
                'sd_min1' => 9.000,
                'median' => 10.100,
                'sd_plus1' => 11.300,
                'sd_plus2' => 12.600,
                'sd_plus3' => 14.000,
                'kbm_gram' => 200,
                'versi' => 'PMK-2-2020',
            ],
        ]);

        return compact('kaderA', 'kaderB', 'balitaId');
    }

    public function test_kader_dapat_melihat_riwayat_terurut_terbaru_dan_kurva_bbu(): void
    {
        $fixture = $this->seedFixture();
        Sanctum::actingAs($fixture['kaderA']);

        $response = $this->getJson("/api/balita/{$fixture['balitaId']}/riwayat");

        $response
            ->assertOk()
            ->assertJsonPath('meta.success', true)
            ->assertJsonPath('meta.code', 'BALITA_HISTORY_LOADED')
            ->assertJsonPath('meta.message', 'Riwayat penimbangan dan kurva KMS berhasil dimuat.')
            ->assertJsonMissingPath('data.balita.nik')
            ->assertJsonPath('data.riwayat.0.tanggal_timbang', '2026-12-30')
            ->assertJsonPath('data.riwayat.0.naik_tidak', 'N')
            ->assertJsonPath('data.riwayat.1.tanggal_timbang', '2026-10-30')
            ->assertJsonPath('data.riwayat.1.naik_tidak', 'BELUM')
            ->assertJsonCount(2, 'data.kurva_bbu')
            ->assertJsonPath('data.kurva_bbu.0.umur_bulan', 12)
            ->assertJsonStructure([
                'data' => [
                    'balita',
                    'riwayat',
                    'kurva_bbu' => [
                        ['umur_bulan', 'sd_plus1', 'median', 'sd_min2', 'sd_min3'],
                    ],
                ],
            ]);
    }

    public function test_akses_lintas_posyandu_ditolak_403(): void
    {
        $fixture = $this->seedFixture();
        Sanctum::actingAs($fixture['kaderB']);

        $this->getJson("/api/balita/{$fixture['balitaId']}/riwayat")
            ->assertStatus(403)
            ->assertJsonPath('meta.success', false)
            ->assertJsonPath('meta.code', 'FORBIDDEN_ACCESS');
    }

    public function test_balita_tidak_ditemukan_mengembalikan_404(): void
    {
        $fixture = $this->seedFixture();
        Sanctum::actingAs($fixture['kaderA']);

        $missingId = (string) Str::uuid();
        $this->getJson("/api/balita/{$missingId}/riwayat")
            ->assertStatus(404)
            ->assertJsonPath('meta.success', false)
            ->assertJsonPath('meta.code', 'RESOURCE_NOT_FOUND');
    }
}
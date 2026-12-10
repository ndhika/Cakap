<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    /**
     * Mengisi data dummy sintetis (bukan data penduduk asli) untuk kebutuhan uji & demo.
     */
    public function run(): void
    {
        $passwordHash = Hash::make('Password123!');

        DB::table('pengguna')->updateOrInsert(
            ['username' => 'bidan01'],
            [
                'password_hash' => $passwordHash,
                'nama' => 'Bidan Pembina Demo',
                'peran' => 'bidan',
                'posyandu_id' => null,
                'aktif' => true,
            ]
        );

        $bidanId = DB::table('pengguna')->where('username', 'bidan01')->value('pengguna_id');

        DB::table('posyandu')->updateOrInsert(
            ['posyandu_id' => 1],
            [
                'nama' => 'Posyandu Melati 01',
                'desa' => 'Desa Sukamaju',
                'rw' => 'RW 01',
                'bidan_pembina_id' => $bidanId,
            ]
        );

        DB::table('pengguna')->updateOrInsert(
            ['username' => 'kader01'],
            [
                'password_hash' => $passwordHash,
                'nama' => 'Kader Melati Demo',
                'peran' => 'kader',
                'posyandu_id' => 1,
                'aktif' => true,
            ]
        );

        $kaderId = DB::table('pengguna')->where('username', 'kader01')->value('pengguna_id');

        $waliId = '550e8400-e29b-41d4-a716-446655440001';
        $balitaId = '550e8400-e29b-41d4-a716-446655440002';
        $persetujuanId = '550e8400-e29b-41d4-a716-446655440003';

        DB::table('wali')->updateOrInsert(
            ['wali_id' => $waliId],
            [
                'nama' => 'Wali Contoh 01',
                'telepon' => '081200000001',
                'nik_terenkripsi' => null,
                'hubungan' => 'Ibu',
                'otp_hash' => null,
                'otp_kadaluarsa' => null,
                'otp_percobaan' => 0,
                'otp_diminta_pada' => null,
            ]
        );

        DB::table('balita')->updateOrInsert(
            ['balita_id' => $balitaId],
            [
                'nama' => 'Balita Contoh 01',
                'tanggal_lahir' => '2025-09-10',
                'jenis_kelamin' => 'L',
                'posyandu_id' => 1,
                'wali_id' => $waliId,
                'punya_kms' => true,
                'dibuat_pada' => '2026-01-10T08:00:00Z',
            ]
        );

        DB::table('persetujuan_wali')->updateOrInsert(
            ['persetujuan_id' => $persetujuanId],
            [
                'balita_id' => $balitaId,
                'wali_id' => $waliId,
                'versi_teks' => 'v1',
                'disetujui_pada' => '2026-01-10T08:00:00Z',
                'dicatat_oleh' => $kaderId,
            ]
        );

        DB::table('standar_antropometri')->updateOrInsert(
            [
                'indeks' => 'BB_U',
                'jenis_kelamin' => 'L',
                'nilai_acuan' => 12.0,
            ],
            [
                'sd_min3' => 6.900,
                'sd_min2' => 7.700,
                'sd_min1' => 8.600,
                'median' => 9.600,
                'sd_plus1' => 10.800,
                'sd_plus2' => 12.000,
                'sd_plus3' => 13.300,
                'kbm_gram' => null,
                'versi' => 'PMK-2-2020',
            ]
        );

        DB::table('standar_antropometri')->updateOrInsert(
            [
                'indeks' => 'KBM',
                'jenis_kelamin' => 'L',
                'nilai_acuan' => 12.0,
            ],
            [
                'sd_min3' => null,
                'sd_min2' => null,
                'sd_min1' => null,
                'median' => null,
                'sd_plus1' => null,
                'sd_plus2' => null,
                'sd_plus3' => null,
                'kbm_gram' => 200,
                'versi' => 'PMK-2-2020',
            ]
        );
    }
}

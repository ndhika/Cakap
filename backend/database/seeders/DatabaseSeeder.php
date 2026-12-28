<?php

namespace Database\Seeders;

use App\Services\AntropometriService;
use App\Services\NikCryptoService;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(StandarAntropometriSeeder::class);

        $antropometri = app(AntropometriService::class);
        $nikCrypto = app(NikCryptoService::class);
        $standar = $this->loadStandarMap();
        $today = CarbonImmutable::now('Asia/Jakarta')->startOfDay();

        DB::transaction(function () use ($antropometri, $nikCrypto, $standar, $today): void {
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
            $bidanId = (int) DB::table('pengguna')->where('username', 'bidan01')->value('pengguna_id');

            foreach ([
                1 => ['nama' => 'Posyandu Melati 01', 'desa' => 'Desa Sukamaju', 'rw' => 'RW 01'],
                2 => ['nama' => 'Posyandu Mawar 02', 'desa' => 'Desa Sukamaju', 'rw' => 'RW 02'],
            ] as $pid => $pos) {
                DB::table('posyandu')->updateOrInsert(
                    ['posyandu_id' => $pid],
                    $pos + ['bidan_pembina_id' => $bidanId]
                );
            }

            foreach ([
                ['username' => 'kader01', 'nama' => 'Kader Melati Demo', 'posyandu_id' => 1],
                ['username' => 'kader02', 'nama' => 'Kader Mawar Demo', 'posyandu_id' => 2],
            ] as $kader) {
                DB::table('pengguna')->updateOrInsert(
                    ['username' => $kader['username']],
                    [
                        'password_hash' => $passwordHash,
                        'nama' => $kader['nama'],
                        'peran' => 'kader',
                        'posyandu_id' => $kader['posyandu_id'],
                        'aktif' => true,
                    ]
                );
            }

            $kaderIds = [
                1 => (int) DB::table('pengguna')->where('username', 'kader01')->value('pengguna_id'),
                2 => (int) DB::table('pengguna')->where('username', 'kader02')->value('pengguna_id'),
            ];

            // 18 wali sintetis (sebagian tanpa telepon u/ progressive profiling, 3 dgn NIK terenkripsi)
            $walis = [
                ['Siti Aminah', '081200000001', 'Ibu', '3374000000000001'],
                ['Dewi Lestari', '081200000002', 'Ibu', '3374000000000002'],
                ['Rina Kusuma', '081200000003', 'Ibu', null],
                ['Nur Hidayah', '081200000004', 'Ibu', null],
                ['Sri Wahyuni', null, 'Ibu', null],
                ['Yuniarti Putri', '081200000006', 'Ibu', null],
                ['Ratna Sari', '081200000007', 'Ibu', '3374000000000003'],
                ['Laila Rahma', '081200000008', 'Ibu', null],
                ['Kartini', null, 'Ibu', null],
                ['Fitriani', '081200000010', 'Ibu', null],
                ['Maya Anggraini', '081200000011', 'Ibu', null],
                ['Novianti', '081200000012', 'Ibu', null],
                ['Indah Permata', '081200000013', 'Ibu', null],
                ['Agus Setiawan', '081200000014', 'Ayah', null],
                ['Wulan Dari', null, 'Ibu', null],
                ['Tuti Alawiyah', '081200000016', 'Ibu', null],
                ['Mega Puspita', '081200000017', 'Ibu', null],
                ['Hendra Wijaya', null, 'Ayah', null],
            ];

            $waliUuids = [];
            foreach ($walis as $i => [$nama, $telepon, $hubungan, $nikPlain]) {
                $n = $i + 1;
                $waliId = sprintf('550e8400-e29b-41d4-a716-0000000001%02d', $n);
                $waliUuids[$n] = $waliId;

                DB::table('wali')->updateOrInsert(
                    ['wali_id' => $waliId],
                    [
                        'nama' => $nama,
                        'telepon' => $telepon,
                        'nik_terenkripsi' => $nikCrypto->encrypt($nikPlain),
                        'hubungan' => $hubungan,
                        'otp_hash' => null,
                        'otp_kadaluarsa' => null,
                        'otp_percobaan' => 0,
                        'otp_diminta_pada' => null,
                    ]
                );
            }

            // 22 balita sintetis di 2 posyandu beserta rangkaian penimbangan [bulanLaluOffset, beratKg, tinggiCm, posisi]
            // Skenario mencakup: Normal (N & BELUM), 1T, 2T (>7hr TERTUNDA), BGM (>7hr TERTUNDA), Wasting, Turun Ekstrem.
            $balitaSpecs = [
                // 01: 2T (2 bulan berturut-turut naik < 200g) -> rujukan TERTUNDA (12 hari lalu)
                ['Bima Pratama', 'L', 1, 1, 14, true, [
                    [2, 8.90, 76.0, 'terlentang'],
                    [1, 9.00, 76.5, 'terlentang'],
                    [0, 9.10, 77.0, 'terlentang'],
                ], ['kode' => 'TKT-7F3A12', 'status' => 'diterbitkan', 'kirim' => 'terkirim', 'days_ago' => 12]],
                // 02: BGM (BB/U < -3 SD) -> rujukan TERTUNDA (10 hari lalu)
                ['Nadia Putri', 'P', 1, 2, 18, true, [
                    [1, 6.70, 73.0, 'terlentang'],
                    [0, 6.80, 73.5, 'terlentang'],
                ], ['kode' => 'TKT-8B2C41', 'status' => 'diterbitkan', 'kirim' => 'qr_luring', 'days_ago' => 10]],
                // 03: Wasting (BB/TB < -2 SD) -> rujukan diterbitkan baru (2 hari lalu)
                ['Raka Aditya', 'L', 1, 3, 26, true, [
                    [1, 9.70, 89.5, 'berdiri'],
                    [0, 9.80, 90.0, 'berdiri'],
                ], ['kode' => 'TKT-9K4M21', 'status' => 'diterbitkan', 'kirim' => 'belum', 'days_ago' => 2]],
                // 04: Turun Ekstrem (> 1 kg pada usia < 24 bln) di Posyandu 2 -> rujukan diterima
                ['Alya Zahra', 'P', 2, 4, 15, true, [
                    [1, 9.50, 76.0, 'terlentang'],
                    [0, 8.20, 76.0, 'terlentang'],
                ], ['kode' => 'TKT-5P9Q33', 'status' => 'diterima', 'kirim' => 'terkirim', 'days_ago' => 4]],
                // 05: 2T + Wasting di Posyandu 2 -> rujukan ditindaklanjuti bidan01
                ['Fajar Ramadhan', 'L', 2, 5, 20, true, [
                    [2, 9.30, 83.0, 'terlentang'],
                    [1, 9.35, 83.5, 'terlentang'],
                    [0, 9.35, 84.0, 'terlentang'],
                ], ['kode' => 'TKT-4N7R88', 'status' => 'ditindaklanjuti', 'kirim' => 'terkirim', 'days_ago' => 5]],
                // 06: 1T (naik < KBM 1 bulan saja, tidak dirujuk)
                ['Daffa Mahendra', 'L', 1, 6, 16, true, [
                    [1, 10.10, 79.0, 'terlentang'],
                    [0, 10.15, 79.5, 'terlentang'],
                ], null],
                // 07..22: Variasi normal (N dan BELUM) tersebar di Posyandu 1 & 2
                ['Kayla Salsabila', 'P', 1, 1, 6, true, [[1, 6.80, 65.0, 'terlentang'], [0, 7.30, 66.0, 'terlentang']], null],
                ['Bagas Saputra', 'L', 1, 2, 30, true, [[1, 13.00, 91.0, 'berdiri'], [0, 13.30, 91.5, 'berdiri']], null],
                ['Citra Kirana', 'P', 1, 7, 10, true, [[1, 8.10, 71.0, 'terlentang'], [0, 8.50, 72.0, 'terlentang']], null],
                ['Dimas Prakoso', 'L', 1, 8, 36, false, [[1, 14.00, 95.5, 'berdiri'], [0, 14.30, 96.0, 'berdiri']], null],
                ['Eka Lestari', 'P', 1, 9, 4, true, [[0, 6.40, 62.0, 'terlentang']], null],
                ['Farhan Hakim', 'L', 1, 10, 19, true, [[1, 10.90, 82.0, 'terlentang'], [0, 11.20, 83.0, 'terlentang']], null],
                ['Gita Maharani', 'P', 1, 11, 28, true, [[1, 12.10, 88.5, 'berdiri'], [0, 12.40, 89.0, 'berdiri']], null],
                ['Hafiz Akbar', 'L', 1, 12, 8, true, [[1, 8.20, 70.0, 'terlentang'], [0, 8.60, 71.0, 'terlentang']], null],
                ['Intan Permata', 'P', 1, 13, 42, true, [[0, 15.00, 99.0, 'berdiri']], null],
                ['Jihan Aulia', 'P', 1, 14, 12, false, [[0, 8.90, 74.0, 'terlentang']], null],
                ['Kenza Alvaro', 'L', 2, 15, 22, true, [[1, 11.50, 85.0, 'terlentang'], [0, 11.80, 85.5, 'terlentang']], null],
                ['Larasati Dewi', 'P', 2, 16, 33, true, [[0, 13.40, 93.0, 'berdiri']], null],
                ['Maulana Yusuf', 'L', 2, 17, 7, true, [[1, 7.80, 68.5, 'terlentang'], [0, 8.30, 69.5, 'terlentang']], null],
                ['Nabila Azzahra', 'P', 2, 18, 48, true, [[0, 16.00, 102.5, 'berdiri']], null],
                ['Omar Syahputra', 'L', 2, 3, 25, true, [[0, 12.20, 88.0, 'berdiri']], null],
                ['Putri Melani', 'P', 2, 6, 13, true, [[0, 9.20, 75.0, 'terlentang']], null],
            ];

            foreach ($balitaSpecs as $idx => [$nama, $jk, $posyanduId, $waliIdx, $umurSekarang, $kms, $timbangList, $rujukanSpec]) {
                $bNum = $idx + 1;
                $balitaId = sprintf('550e8400-e29b-41d4-a716-0000000002%02d', $bNum);
                $persetujuanId = sprintf('550e8400-e29b-41d4-a716-0000000003%02d', $bNum);
                $waliId = $waliUuids[$waliIdx];
                $tglLahir = $today->subMonthsNoOverflow($umurSekarang)->format('Y-m-d');
                $dibuatPada = $today->subMonthsNoOverflow(min($umurSekarang, 3))->toIso8601String();
                $kaderId = $kaderIds[$posyanduId];

                DB::table('balita')->updateOrInsert(
                    ['balita_id' => $balitaId],
                    [
                        'nama' => $nama,
                        'tanggal_lahir' => $tglLahir,
                        'jenis_kelamin' => $jk,
                        'posyandu_id' => $posyanduId,
                        'wali_id' => $waliId,
                        'punya_kms' => $kms,
                        'dibuat_pada' => $dibuatPada,
                    ]
                );

                DB::table('persetujuan_wali')->updateOrInsert(
                    ['persetujuan_id' => $persetujuanId],
                    [
                        'balita_id' => $balitaId,
                        'wali_id' => $waliId,
                        'versi_teks' => 'v1',
                        'disetujui_pada' => $dibuatPada,
                        'dicatat_oleh' => $kaderId,
                    ]
                );

                $prev = null;
                $lastPenimbanganId = null;
                $lastStatus = null;
                foreach ($timbangList as $tIdx => [$monthsAgo, $berat, $tinggi, $posisi]) {
                    $pId = sprintf('550e8400-e29b-41d4-a716-00000000%02d%02d', $bNum, $tIdx + 1);
                    $daysBack = $monthsAgo === 0 ? ($rujukanSpec['days_ago'] ?? 1) : 0;
                    $tglTimbang = $monthsAgo === 0
                        ? $today->subDays($daysBack)
                        : $today->subMonthsNoOverflow($monthsAgo)->startOfMonth()->addDays(10);
                    $umurSaatTimbang = max(0, $umurSekarang - $monthsAgo);
                    $stamp = $tglTimbang->addHours(9)->toIso8601String();

                    DB::table('penimbangan')->updateOrInsert(
                        ['penimbangan_id' => $pId],
                        [
                            'balita_id' => $balitaId,
                            'tanggal_timbang' => $tglTimbang->format('Y-m-d'),
                            'berat_kg' => $berat,
                            'tinggi_cm' => $tinggi,
                            'posisi_ukur' => $posisi,
                            'umur_bulan' => $umurSaatTimbang,
                            'dicatat_oleh' => $kaderId,
                            'dibuat_pada' => $stamp,
                            'diterima_server_pada' => $stamp,
                        ]
                    );

                    $status = $this->hitungStatusGizi(
                        $antropometri,
                        $standar,
                        $jk,
                        $umurSaatTimbang,
                        $berat,
                        $tinggi,
                        $posisi,
                        $prev
                    );

                    DB::table('status_gizi')->updateOrInsert(
                        ['penimbangan_id' => $pId],
                        $status
                    );

                    $prev = ['berat' => $berat, 'naik_tidak' => $status['naik_tidak']];
                    $lastPenimbanganId = $pId;
                    $lastStatus = $status;
                }

                if ($rujukanSpec !== null && $lastPenimbanganId !== null && $lastStatus !== null) {
                    $rId = sprintf('550e8400-e29b-41d4-a716-0000000004%02d', $bNum);
                    $terbitAt = $today->subDays($rujukanSpec['days_ago'])->addHours(9);
                    $status = $rujukanSpec['status'];
                    $alasan = $lastStatus['alasan_rujukan'] ?: 'Pemantauan risiko pertumbuhan';

                    DB::table('rujukan')->updateOrInsert(
                        ['rujukan_id' => $rId],
                        [
                            'kode_tiket' => $rujukanSpec['kode'],
                            'balita_id' => $balitaId,
                            'penimbangan_id' => $lastPenimbanganId,
                            'alasan' => $alasan,
                            'status' => $status,
                            'status_kirim' => $rujukanSpec['kirim'],
                            'dikirim_pada' => in_array($rujukanSpec['kirim'], ['terkirim', 'qr_luring'], true) ? $terbitAt->addMinutes(5)->toIso8601String() : null,
                            'diterbitkan_oleh' => $kaderId,
                            'diterbitkan_pada' => $terbitAt->toIso8601String(),
                            'diterima_server_pada' => $terbitAt->addMinutes(10)->toIso8601String(),
                            'diterima_pada' => in_array($status, ['diterima', 'ditindaklanjuti'], true) ? $terbitAt->addDay()->toIso8601String() : null,
                            'selesai_pada' => null,
                        ]
                    );

                    if ($status === 'ditindaklanjuti') {
                        $tlId = sprintf('550e8400-e29b-41d4-a716-0000000005%02d', $bNum);
                        $auditId = sprintf('550e8400-e29b-41d4-a716-0000000006%02d', $bNum);
                        $tlAt = $terbitAt->addDays(2)->toIso8601String();

                        DB::table('tindak_lanjut')->updateOrInsert(
                            ['tindak_lanjut_id' => $tlId],
                            [
                                'rujukan_id' => $rId,
                                'dicatat_oleh' => $bidanId,
                                'catatan' => 'Konfirmasi antropometri ulang dan edukasi MP-ASI padat gizi bersama orang tua.',
                                'status_baru' => 'ditindaklanjuti',
                                'dicatat_pada' => $tlAt,
                            ]
                        );

                        DB::table('jejak_audit')->updateOrInsert(
                            ['audit_id' => $auditId],
                            [
                                'pengguna_id' => $bidanId,
                                'jenis_aksi' => 'ubah_status_rujukan',
                                'jenis_objek' => 'Rujukan',
                                'objek_id' => $rId,
                                'detail' => 'Status diperbarui menjadi ditindaklanjuti',
                                'waktu' => $tlAt,
                            ]
                        );
                    }
                }
            }
        });
    }

    private function loadStandarMap(): array
    {
        $map = [];
        foreach (DB::table('standar_antropometri')->get() as $row) {
            $key = $row->indeks . '|' . $row->jenis_kelamin . '|' . number_format((float) $row->nilai_acuan, 1, '.', '');
            $map[$key] = $row;
        }

        return $map;
    }

    private function hitungStatusGizi(
        AntropometriService $svc,
        array $standar,
        string $jk,
        int $umur,
        float $berat,
        float $tinggi,
        string $posisi,
        ?array $prev
    ): array {
        $tinggiKoreksi = $svc->koreksiTinggiCm($tinggi, $umur, $posisi);
        $tinggiStep = number_format(round($tinggiKoreksi * 2) / 2, 1, '.', '');
        $umurKey = number_format((float) $umur, 1, '.', '');

        $refBbu = $standar["BB_U|{$jk}|{$umurKey}"] ?? null;
        $refTbu = $standar[($umur < 24 ? 'PB_U' : 'TB_U') . "|{$jk}|{$umurKey}"] ?? null;
        $refBbtb = $standar[($umur < 24 ? 'BB_PB' : 'BB_TB') . "|{$jk}|{$tinggiStep}"] ?? null;

        $zBbu = $refBbu ? $svc->hitungZScore($berat, (float) $refBbu->median, (float) $refBbu->sd_min1, (float) $refBbu->sd_plus1) : null;
        $zTbu = $refTbu ? $svc->hitungZScore($tinggiKoreksi, (float) $refTbu->median, (float) $refTbu->sd_min1, (float) $refTbu->sd_plus1) : null;
        $zBbtb = $refBbtb ? $svc->hitungZScore($berat, (float) $refBbtb->median, (float) $refBbtb->sd_min1, (float) $refBbtb->sd_plus1) : null;

        $deltaGram = $prev !== null ? (int) round(($berat - $prev['berat']) * 1000) : null;
        $kbmRow = $standar["KBM|{$jk}|{$umurKey}"] ?? null;
        $naikTidak = $svc->evaluasiKenaikanBerat($deltaGram, $kbmRow ? (int) $kbmRow->kbm_gram : null);
        $duaT = $naikTidak === 'T' && ($prev['naik_tidak'] ?? null) === 'T';
        $bgm = $zBbu !== null && $zBbu < -3.0;
        $rujukan = $svc->evaluasiPemicuRujukan($duaT, $zBbu, $zBbtb, $umur, $deltaGram);

        return [
            'z_bbu' => $zBbu,
            'z_tbu' => $zTbu,
            'z_bbtb' => $zBbtb,
            'kategori_bbu' => $this->kategoriBbu($zBbu),
            'kategori_tbu' => $this->kategoriTbu($zTbu),
            'kategori_bbtb' => $this->kategoriBbtb($zBbtb),
            'naik_tidak' => $naikTidak,
            'dua_t' => $duaT,
            'bgm' => $bgm,
            'perlu_rujukan' => $rujukan['perlu_rujukan'],
            'alasan_rujukan' => $rujukan['alasan_rujukan'] !== '' ? $rujukan['alasan_rujukan'] : null,
            'versi_standar' => 'PMK-2-2020',
        ];
    }

    private function kategoriBbu(?float $z): ?string
    {
        if ($z === null) {
            return null;
        }
        if ($z < -3.0) {
            return 'Berat badan sangat kurang';
        }
        if ($z < -2.0) {
            return 'Berat badan kurang';
        }
        if ($z <= 1.0) {
            return 'Berat badan normal';
        }

        return 'Risiko berat badan lebih';
    }

    private function kategoriTbu(?float $z): ?string
    {
        if ($z === null) {
            return null;
        }
        if ($z < -3.0) {
            return 'Sangat pendek';
        }
        if ($z < -2.0) {
            return 'Pendek';
        }
        if ($z <= 3.0) {
            return 'Normal';
        }

        return 'Tinggi';
    }

    private function kategoriBbtb(?float $z): ?string
    {
        if ($z === null) {
            return null;
        }
        if ($z < -3.0) {
            return 'Gizi buruk';
        }
        if ($z < -2.0) {
            return 'Gizi kurang';
        }
        if ($z <= 1.0) {
            return 'Gizi baik';
        }
        if ($z <= 2.0) {
            return 'Berisiko gizi lebih';
        }
        if ($z <= 3.0) {
            return 'Gizi lebih';
        }

        return 'Obesitas';
    }
}

<?php

namespace Tests\Unit;

use App\Services\AntropometriService;
use Tests\TestCase;

class AntropometriServiceTest extends TestCase
{
    private AntropometriService $service;

    /**
     * Sampel baris tabel acuan Permenkes No. 2/2020 untuk uji deterministik pendekatan 1-SD & paritas JS <-> PHP.
     *
     * @var array<int, array<string, mixed>>
     */
    private array $standarPmkTest = [
        // BB/U Laki-laki
        ['indeks' => 'BB_U', 'jenis_kelamin' => 'L', 'nilai_acuan' => 6, 'sd_min3' => 5.7, 'sd_min2' => 6.4, 'sd_min1' => 7.1, 'median' => 7.9, 'sd_plus1' => 8.8, 'sd_plus2' => 9.8, 'sd_plus3' => 10.9, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'BB_U', 'jenis_kelamin' => 'L', 'nilai_acuan' => 12, 'sd_min3' => 6.9, 'sd_min2' => 7.7, 'sd_min1' => 8.6, 'median' => 9.6, 'sd_plus1' => 10.8, 'sd_plus2' => 12.0, 'sd_plus3' => 13.3, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'BB_U', 'jenis_kelamin' => 'L', 'nilai_acuan' => 23, 'sd_min3' => 8.5, 'sd_min2' => 9.5, 'sd_min1' => 10.7, 'median' => 12.0, 'sd_plus1' => 13.4, 'sd_plus2' => 15.0, 'sd_plus3' => 16.8, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'BB_U', 'jenis_kelamin' => 'L', 'nilai_acuan' => 25, 'sd_min3' => 8.8, 'sd_min2' => 9.8, 'sd_min1' => 11.0, 'median' => 12.4, 'sd_plus1' => 13.8, 'sd_plus2' => 15.5, 'sd_plus3' => 17.4, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'BB_U', 'jenis_kelamin' => 'L', 'nilai_acuan' => 36, 'sd_min3' => 10.2, 'sd_min2' => 11.3, 'sd_min1' => 12.7, 'median' => 14.3, 'sd_plus1' => 16.0, 'sd_plus2' => 18.0, 'sd_plus3' => 20.4, 'versi' => 'PMK-2-2020'],

        // BB/U Perempuan
        ['indeks' => 'BB_U', 'jenis_kelamin' => 'P', 'nilai_acuan' => 12, 'sd_min3' => 6.3, 'sd_min2' => 7.0, 'sd_min1' => 7.9, 'median' => 8.9, 'sd_plus1' => 10.1, 'sd_plus2' => 11.5, 'sd_plus3' => 13.1, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'BB_U', 'jenis_kelamin' => 'P', 'nilai_acuan' => 24, 'sd_min3' => 8.1, 'sd_min2' => 9.0, 'sd_min1' => 10.2, 'median' => 11.5, 'sd_plus1' => 13.0, 'sd_plus2' => 14.8, 'sd_plus3' => 17.0, 'versi' => 'PMK-2-2020'],

        // PB/U & TB/U Laki-laki
        ['indeks' => 'PB_U', 'jenis_kelamin' => 'L', 'nilai_acuan' => 6, 'sd_min3' => 61.2, 'sd_min2' => 63.3, 'sd_min1' => 65.5, 'median' => 67.6, 'sd_plus1' => 69.8, 'sd_plus2' => 71.9, 'sd_plus3' => 74.0, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'PB_U', 'jenis_kelamin' => 'L', 'nilai_acuan' => 12, 'sd_min3' => 68.6, 'sd_min2' => 71.0, 'sd_min1' => 73.4, 'median' => 75.7, 'sd_plus1' => 78.1, 'sd_plus2' => 80.5, 'sd_plus3' => 82.9, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'PB_U', 'jenis_kelamin' => 'L', 'nilai_acuan' => 23, 'sd_min3' => 77.8, 'sd_min2' => 80.9, 'sd_min1' => 83.9, 'median' => 86.9, 'sd_plus1' => 89.9, 'sd_plus2' => 92.9, 'sd_plus3' => 95.9, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'TB_U', 'jenis_kelamin' => 'L', 'nilai_acuan' => 25, 'sd_min3' => 78.6, 'sd_min2' => 81.7, 'sd_min1' => 84.9, 'median' => 88.0, 'sd_plus1' => 91.1, 'sd_plus2' => 94.2, 'sd_plus3' => 97.3, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'TB_U', 'jenis_kelamin' => 'L', 'nilai_acuan' => 36, 'sd_min3' => 87.1, 'sd_min2' => 90.4, 'sd_min1' => 93.8, 'median' => 96.1, 'sd_plus1' => 100.5, 'sd_plus2' => 103.9, 'sd_plus3' => 107.2, 'versi' => 'PMK-2-2020'],

        // PB/U & TB/U Perempuan
        ['indeks' => 'PB_U', 'jenis_kelamin' => 'P', 'nilai_acuan' => 12, 'sd_min3' => 66.3, 'sd_min2' => 68.9, 'sd_min1' => 71.4, 'median' => 74.0, 'sd_plus1' => 76.6, 'sd_plus2' => 79.2, 'sd_plus3' => 81.7, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'TB_U', 'jenis_kelamin' => 'P', 'nilai_acuan' => 24, 'sd_min3' => 76.0, 'sd_min2' => 79.3, 'sd_min1' => 82.5, 'median' => 85.7, 'sd_plus1' => 88.9, 'sd_plus2' => 92.2, 'sd_plus3' => 95.4, 'versi' => 'PMK-2-2020'],

        // BB/PB & BB/TB Laki-laki
        ['indeks' => 'BB_PB', 'jenis_kelamin' => 'L', 'nilai_acuan' => 67.5, 'sd_min3' => 6.3, 'sd_min2' => 6.8, 'sd_min1' => 7.4, 'median' => 8.0, 'sd_plus1' => 8.7, 'sd_plus2' => 9.4, 'sd_plus3' => 10.2, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'BB_PB', 'jenis_kelamin' => 'L', 'nilai_acuan' => 75.5, 'sd_min3' => 7.7, 'sd_min2' => 8.3, 'sd_min1' => 9.0, 'median' => 9.7, 'sd_plus1' => 10.6, 'sd_plus2' => 11.5, 'sd_plus3' => 12.5, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'BB_PB', 'jenis_kelamin' => 'L', 'nilai_acuan' => 87.5, 'sd_min3' => 9.9, 'sd_min2' => 10.7, 'sd_min1' => 11.5, 'median' => 12.4, 'sd_plus1' => 13.5, 'sd_plus2' => 14.7, 'sd_plus3' => 16.0, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'BB_TB', 'jenis_kelamin' => 'L', 'nilai_acuan' => 87.5, 'sd_min3' => 9.7, 'sd_min2' => 10.5, 'sd_min1' => 11.3, 'median' => 12.3, 'sd_plus1' => 13.3, 'sd_plus2' => 14.5, 'sd_plus3' => 15.8, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'BB_TB', 'jenis_kelamin' => 'L', 'nilai_acuan' => 96.0, 'sd_min3' => 11.3, 'sd_min2' => 12.2, 'sd_min1' => 13.2, 'median' => 14.3, 'sd_plus1' => 15.5, 'sd_plus2' => 16.9, 'sd_plus3' => 18.4, 'versi' => 'PMK-2-2020'],

        // BB/PB & BB/TB Perempuan
        ['indeks' => 'BB_PB', 'jenis_kelamin' => 'P', 'nilai_acuan' => 74.0, 'sd_min3' => 6.9, 'sd_min2' => 7.5, 'sd_min1' => 8.2, 'median' => 9.0, 'sd_plus1' => 9.8, 'sd_plus2' => 10.8, 'sd_plus3' => 11.9, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'BB_TB', 'jenis_kelamin' => 'P', 'nilai_acuan' => 86.5, 'sd_min3' => 9.1, 'sd_min2' => 9.9, 'sd_min1' => 10.8, 'median' => 11.8, 'sd_plus1' => 12.9, 'sd_plus2' => 14.1, 'sd_plus3' => 15.5, 'versi' => 'PMK-2-2020'],

        // KBM
        ['indeks' => 'KBM', 'jenis_kelamin' => 'L', 'nilai_acuan' => 6, 'kbm_gram' => 400, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'KBM', 'jenis_kelamin' => 'L', 'nilai_acuan' => 12, 'kbm_gram' => 200, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'KBM', 'jenis_kelamin' => 'L', 'nilai_acuan' => 23, 'kbm_gram' => 200, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'KBM', 'jenis_kelamin' => 'L', 'nilai_acuan' => 25, 'kbm_gram' => 200, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'KBM', 'jenis_kelamin' => 'L', 'nilai_acuan' => 36, 'kbm_gram' => 200, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'KBM', 'jenis_kelamin' => 'P', 'nilai_acuan' => 12, 'kbm_gram' => 200, 'versi' => 'PMK-2-2020'],
        ['indeks' => 'KBM', 'jenis_kelamin' => 'P', 'nilai_acuan' => 24, 'kbm_gram' => 200, 'versi' => 'PMK-2-2020'],
    ];

    protected function setUp(): void
    {
        parent::setUp();
        $this->service = new AntropometriService();
    }

    public function test_round_half_up_2_desimal_simetris(): void
    {
        $this->assertSame(1.01, $this->service->roundHalfUp(1.005, 2));
        $this->assertSame(-1.01, $this->service->roundHalfUp(-1.005, 2));
        $this->assertSame(-2.01, $this->service->roundHalfUp(-2.005, 2));
        $this->assertSame(-3.01, $this->service->roundHalfUp(-3.005, 2));
        $this->assertSame(-2.0, $this->service->roundHalfUp(-2.004, 2));
        $this->assertSame(2.68, $this->service->roundHalfUp(2.675, 2));
        $this->assertSame(0.0, $this->service->roundHalfUp(-0.001, 2));
        $this->assertSame(-3.13, $this->service->roundHalfUp(-3.1249999999999973, 2));
        $this->assertSame(-1.38, $this->service->roundHalfUp(-1.3749999999999996, 2));
    }

    public function test_hitung_umur_bulan_penuh(): void
    {
        $this->assertSame(0, $this->service->hitungUmurBulan('2025-01-15', '2025-02-14'));
        $this->assertSame(1, $this->service->hitungUmurBulan('2025-01-15', '2025-02-15'));
        $this->assertSame(23, $this->service->hitungUmurBulan('2024-01-15', '2025-12-15'));
        $this->assertSame(23, $this->service->hitungUmurBulan('2024-01-15', '2026-01-14'));
        $this->assertSame(24, $this->service->hitungUmurBulan('2024-01-15', '2026-01-15'));
        $this->assertNull($this->service->hitungUmurBulan('2026-02-01', '2026-01-15'));
        $this->assertNull($this->service->hitungUmurBulan('2025-02-30', '2026-01-15'));
    }

    public function test_koreksi_posisi_umur_23_dan_25_bulan(): void
    {
        $this->assertSame(87.5, $this->service->koreksiTinggiCm(86.8, 23, 'berdiri'));
        $this->assertSame(86.8, $this->service->koreksiTinggiCm(86.8, 23, 'terlentang'));
        $this->assertSame(87.5, $this->service->koreksiTinggiCm(88.2, 25, 'terlentang'));
        $this->assertSame(88.2, $this->service->koreksiTinggiCm(88.2, 25, 'berdiri'));
        $this->assertSame(85.3, $this->service->koreksiTinggiCm(86.0, 24, 'terlentang'));

        $res23 = $this->service->evaluasiAntropometri([
            'berat_kg' => 12.4,
            'tinggi_cm' => 86.8,
            'posisi_ukur' => 'berdiri',
            'jenis_kelamin' => 'L',
            'umur_bulan' => 23,
            'tanggal_timbang' => '2026-03-10',
            'standar_rows' => $this->standarPmkTest,
        ]);
        $this->assertSame(87.5, $res23['tinggi_koreksi_cm']);
        $this->assertSame(0.2, $res23['z_tbu']);
        $this->assertSame(0.0, $res23['z_bbtb']);

        $res25 = $this->service->evaluasiAntropometri([
            'berat_kg' => 12.3,
            'tinggi_cm' => 88.2,
            'posisi_ukur' => 'terlentang',
            'jenis_kelamin' => 'L',
            'umur_bulan' => 25,
            'tanggal_timbang' => '2026-03-10',
            'standar_rows' => $this->standarPmkTest,
        ]);
        $this->assertSame(87.5, $res25['tinggi_koreksi_cm']);
        $this->assertSame(-0.16, $res25['z_tbu']);
        $this->assertSame(0.0, $res25['z_bbtb']);
    }

    public function test_bva_titik_batas_tepat_3_indeks(): void
    {
        // BB/U
        $this->assertSame('Berat badan sangat kurang', $this->service->tentukanKategoriBbu(-3.01));
        $this->assertSame('Berat badan kurang', $this->service->tentukanKategoriBbu(-3.0));
        $this->assertSame('Berat badan kurang', $this->service->tentukanKategoriBbu(-2.01));
        $this->assertSame('Berat badan normal', $this->service->tentukanKategoriBbu(-2.0));
        $this->assertSame('Berat badan normal', $this->service->tentukanKategoriBbu(1.0));
        $this->assertSame('Risiko berat badan lebih', $this->service->tentukanKategoriBbu(1.01));

        // PB/TB-U
        $this->assertSame('Sangat pendek', $this->service->tentukanKategoriTbu(-3.01));
        $this->assertSame('Pendek', $this->service->tentukanKategoriTbu(-3.0));
        $this->assertSame('Pendek', $this->service->tentukanKategoriTbu(-2.01));
        $this->assertSame('Normal', $this->service->tentukanKategoriTbu(-2.0));
        $this->assertSame('Normal', $this->service->tentukanKategoriTbu(1.0));
        $this->assertSame('Normal', $this->service->tentukanKategoriTbu(2.0));
        $this->assertSame('Normal', $this->service->tentukanKategoriTbu(3.0));
        $this->assertSame('Tinggi', $this->service->tentukanKategoriTbu(3.01));

        // BB/PB-TB
        $this->assertSame('Gizi buruk', $this->service->tentukanKategoriBbtb(-3.01));
        $this->assertSame('Gizi kurang', $this->service->tentukanKategoriBbtb(-3.0));
        $this->assertSame('Gizi kurang', $this->service->tentukanKategoriBbtb(-2.01));
        $this->assertSame('Gizi baik', $this->service->tentukanKategoriBbtb(-2.0));
        $this->assertSame('Gizi baik', $this->service->tentukanKategoriBbtb(1.0));
        $this->assertSame('Berisiko gizi lebih', $this->service->tentukanKategoriBbtb(1.01));
        $this->assertSame('Berisiko gizi lebih', $this->service->tentukanKategoriBbtb(2.0));
        $this->assertSame('Gizi lebih', $this->service->tentukanKategoriBbtb(2.01));
        $this->assertSame('Gizi lebih', $this->service->tentukanKategoriBbtb(3.0));
        $this->assertSame('Obesitas', $this->service->tentukanKategoriBbtb(3.01));
    }

    public function test_5_kasus_permenkes_2_2020(): void
    {
        $cases = [
            [
                'nama' => 'Kasus 1: Laki-laki 6 bln BGM & Gizi buruk',
                'input' => [
                    'berat_kg' => 5.4,
                    'tinggi_cm' => 67.5,
                    'posisi_ukur' => 'terlentang',
                    'jenis_kelamin' => 'L',
                    'umur_bulan' => 6,
                    'tanggal_timbang' => '2026-03-10',
                    'riwayat' => [['tanggal_timbang' => '2026-02-10', 'berat_kg' => 5.5, 'naik_tidak' => 'N']],
                    'standar_rows' => $this->standarPmkTest,
                ],
                'expected' => [
                    'z_bbu' => -3.13,
                    'z_tbu' => -0.05,
                    'z_bbtb' => -4.33,
                    'kategori_bbu' => 'Berat badan sangat kurang',
                    'kategori_tbu' => 'Normal',
                    'kategori_bbtb' => 'Gizi buruk',
                    'bgm' => true,
                    'naik_tidak' => 'T',
                    'perlu_rujukan' => true,
                ],
            ],
            [
                'nama' => 'Kasus 2: Laki-laki 12 bln z_bbu=-3.12',
                'input' => [
                    'berat_kg' => 6.48,
                    'tinggi_cm' => 75.7,
                    'posisi_ukur' => 'terlentang',
                    'jenis_kelamin' => 'L',
                    'umur_bulan' => 12,
                    'tanggal_timbang' => '2026-03-10',
                    'riwayat' => [['tanggal_timbang' => '2026-02-10', 'berat_kg' => 6.4, 'naik_tidak' => 'N']],
                    'standar_rows' => $this->standarPmkTest,
                ],
                'expected' => [
                    'z_bbu' => -3.12,
                    'z_tbu' => 0.0,
                    'z_bbtb' => -4.6,
                    'kategori_bbu' => 'Berat badan sangat kurang',
                    'kategori_tbu' => 'Normal',
                    'kategori_bbtb' => 'Gizi buruk',
                    'bgm' => true,
                    'naik_tidak' => 'T',
                    'perlu_rujukan' => true,
                ],
            ],
            [
                'nama' => 'Kasus 3: Perempuan 12 bln normal (sekitar median)',
                'input' => [
                    'berat_kg' => 9.0,
                    'tinggi_cm' => 74.0,
                    'posisi_ukur' => 'terlentang',
                    'jenis_kelamin' => 'P',
                    'tanggal_lahir' => '2025-03-10',
                    'tanggal_timbang' => '2026-03-10',
                    'riwayat' => [['tanggal_timbang' => '2026-02-10', 'berat_kg' => 8.7, 'naik_tidak' => 'N']],
                    'standar_rows' => $this->standarPmkTest,
                ],
                'expected' => [
                    'z_bbu' => 0.08,
                    'z_tbu' => 0.0,
                    'z_bbtb' => 0.0,
                    'kategori_bbu' => 'Berat badan normal',
                    'kategori_tbu' => 'Normal',
                    'kategori_bbtb' => 'Gizi baik',
                    'bgm' => false,
                    'naik_tidak' => 'N',
                    'perlu_rujukan' => false,
                ],
            ],
            [
                'nama' => 'Kasus 4: Perempuan 24 bln terlentang (-0.7 cm) berisiko gizi lebih',
                'input' => [
                    'berat_kg' => 13.5,
                    'tinggi_cm' => 87.2,
                    'posisi_ukur' => 'terlentang',
                    'jenis_kelamin' => 'P',
                    'umur_bulan' => 24,
                    'tanggal_timbang' => '2026-03-10',
                    'riwayat' => [['tanggal_timbang' => '2026-02-10', 'berat_kg' => 13.3, 'naik_tidak' => 'N']],
                    'standar_rows' => $this->standarPmkTest,
                ],
                'expected' => [
                    'z_bbu' => 1.33,
                    'z_tbu' => 0.25,
                    'z_bbtb' => 1.55,
                    'kategori_bbu' => 'Risiko berat badan lebih',
                    'kategori_tbu' => 'Normal',
                    'kategori_bbtb' => 'Berisiko gizi lebih',
                    'bgm' => false,
                    'naik_tidak' => 'N',
                    'perlu_rujukan' => false,
                ],
            ],
            [
                'nama' => 'Kasus 5: Laki-laki 36 bln batas tepat -2.00 BB/TB',
                'input' => [
                    'berat_kg' => 12.1,
                    'tinggi_cm' => 96.0,
                    'posisi_ukur' => 'berdiri',
                    'jenis_kelamin' => 'L',
                    'umur_bulan' => 36,
                    'tanggal_timbang' => '2026-03-10',
                    'riwayat' => [['tanggal_timbang' => '2026-02-10', 'berat_kg' => 12.2, 'naik_tidak' => 'N']],
                    'standar_rows' => $this->standarPmkTest,
                ],
                'expected' => [
                    'z_bbu' => -1.38,
                    'z_tbu' => -0.04,
                    'z_bbtb' => -2.0,
                    'kategori_bbu' => 'Berat badan normal',
                    'kategori_tbu' => 'Normal',
                    'kategori_bbtb' => 'Gizi baik',
                    'bgm' => false,
                    'naik_tidak' => 'T',
                    'perlu_rujukan' => false,
                ],
            ],
        ];

        foreach ($cases as $tc) {
            $res = $this->service->evaluasiAntropometri($tc['input']);
            $exp = $tc['expected'];

            $this->assertLessThanOrEqual(0.01, abs($res['z_bbu'] - $exp['z_bbu']), $tc['nama']);
            $this->assertLessThanOrEqual(0.01, abs($res['z_tbu'] - $exp['z_tbu']), $tc['nama']);
            $this->assertLessThanOrEqual(0.01, abs($res['z_bbtb'] - $exp['z_bbtb']), $tc['nama']);
            $this->assertSame($exp['z_bbu'], $res['z_bbu'], $tc['nama']);
            $this->assertSame($exp['z_tbu'], $res['z_tbu'], $tc['nama']);
            $this->assertSame($exp['z_bbtb'], $res['z_bbtb'], $tc['nama']);
            $this->assertSame($exp['kategori_bbu'], $res['kategori_bbu'], $tc['nama']);
            $this->assertSame($exp['kategori_tbu'], $res['kategori_tbu'], $tc['nama']);
            $this->assertSame($exp['kategori_bbtb'], $res['kategori_bbtb'], $tc['nama']);
            $this->assertSame($exp['bgm'], $res['bgm'], $tc['nama']);
            $this->assertSame($exp['naik_tidak'], $res['naik_tidak'], $tc['nama']);
            $this->assertSame($exp['perlu_rujukan'], $res['perlu_rujukan'], $tc['nama']);
        }
    }

    public function test_16_kombinasi_tabel_keputusan_pspec4(): void
    {
        $matrix = [
            [true, true, true, true, true],
            [true, true, true, false, true],
            [true, true, false, true, true],
            [true, true, false, false, true],
            [true, false, true, true, true],
            [true, false, true, false, true],
            [true, false, false, true, true],
            [true, false, false, false, true],
            [false, true, true, true, true],
            [false, true, true, false, true],
            [false, true, false, true, true],
            [false, true, false, false, true],
            [false, false, true, true, true],
            [false, false, true, false, true],
            [false, false, false, true, true],
            [false, false, false, false, false],
        ];

        $trueCount = 0;
        foreach ($matrix as $idx => [$c1, $c2, $c3, $c4, $expected]) {
            $result = $this->service->evaluasiPemicuRujukan(
                $c1,
                $c2 ? -3.01 : -3.0,
                $c3 ? -2.01 : -2.0,
                23,
                $c4 ? -1001 : -1000
            );
            $this->assertSame($expected, $result['perlu_rujukan'], 'Baris #' . ($idx + 1));
            if ($result['perlu_rujukan']) {
                $trueCount++;
                $this->assertNotSame('', $result['alasan_rujukan']);
            } else {
                $this->assertSame('', $result['alasan_rujukan']);
            }
        }

        $this->assertSame(15, $trueCount);

        $usia24Turun = $this->service->evaluasiPemicuRujukan(false, -1.0, -1.0, 24, -1500);
        $this->assertFalse($usia24Turun['perlu_rujukan']);
    }

    public function test_aturan_n_t_belum_dan_2t(): void
    {
        $this->assertSame('N', $this->service->evaluasiKenaikanBerat(200, 200));
        $this->assertSame('T', $this->service->evaluasiKenaikanBerat(199, 200));
        $this->assertSame('BELUM', $this->service->evaluasiKenaikanBerat(null, 200));

        $tepatKbm = $this->service->evaluasiAntropometri([
            'berat_kg' => 8.45,
            'tinggi_cm' => 75.5,
            'posisi_ukur' => 'terlentang',
            'jenis_kelamin' => 'L',
            'umur_bulan' => 12,
            'tanggal_timbang' => '2026-01-15',
            'riwayat' => [['tanggal_timbang' => '2025-12-10', 'berat_kg' => 8.25, 'naik_tidak' => 'N']],
            'standar_rows' => $this->standarPmkTest,
        ]);
        $this->assertSame(200, $tepatKbm['selisih_gram']);
        $this->assertSame('N', $tepatKbm['naik_tidak']);
        $this->assertFalse($tepatKbm['dua_t']);

        $absenBulan = $this->service->evaluasiAntropometri([
            'berat_kg' => 8.5,
            'tinggi_cm' => 75.5,
            'posisi_ukur' => 'terlentang',
            'jenis_kelamin' => 'L',
            'umur_bulan' => 12,
            'tanggal_timbang' => '2026-03-10',
            'riwayat' => [['tanggal_timbang' => '2026-01-10', 'berat_kg' => 8.6, 'naik_tidak' => 'T']],
            'standar_rows' => $this->standarPmkTest,
        ]);
        $this->assertSame('BELUM', $absenBulan['naik_tidak']);
        $this->assertFalse($absenBulan['dua_t']);
        $this->assertSame('warning', $absenBulan['meta']['level']);
        $this->assertSame('NO_PREVIOUS_MONTH_HISTORY', $absenBulan['meta']['code']);

        $duaT = $this->service->evaluasiAntropometri([
            'berat_kg' => 8.6,
            'tinggi_cm' => 75.5,
            'posisi_ukur' => 'terlentang',
            'jenis_kelamin' => 'L',
            'umur_bulan' => 12,
            'tanggal_timbang' => '2026-03-10',
            'riwayat' => [
                ['tanggal_timbang' => '2026-01-10', 'berat_kg' => 8.55, 'umur_bulan' => 10],
                ['tanggal_timbang' => '2026-02-10', 'berat_kg' => 8.6, 'umur_bulan' => 11, 'naik_tidak' => 'T'],
            ],
            'standar_rows' => $this->standarPmkTest,
        ]);
        $this->assertSame('T', $duaT['naik_tidak']);
        $this->assertTrue($duaT['dua_t']);
        $this->assertTrue($duaT['perlu_rujukan']);
        $this->assertStringContainsString('2T', $duaT['alasan_rujukan']);
    }

    public function test_edge_cases_dan_kontrak_meta_api_response(): void
    {
        $emptyCache = $this->service->evaluasiAntropometri([
            'berat_kg' => 9.6,
            'tinggi_cm' => 75.7,
            'posisi_ukur' => 'terlentang',
            'jenis_kelamin' => 'L',
            'umur_bulan' => 12,
            'tanggal_timbang' => '2026-03-10',
            'standar_rows' => [],
        ]);
        $this->assertNull($emptyCache['z_bbu']);
        $this->assertNull($emptyCache['z_tbu']);
        $this->assertNull($emptyCache['z_bbtb']);
        $this->assertSame('warning', $emptyCache['meta']['level']);
        $this->assertSame('STANDAR_CACHE_EMPTY', $emptyCache['meta']['code']);

        $outHeight = $this->service->evaluasiAntropometri([
            'berat_kg' => 9.6,
            'tinggi_cm' => 111.0,
            'posisi_ukur' => 'terlentang',
            'jenis_kelamin' => 'L',
            'umur_bulan' => 12,
            'tanggal_timbang' => '2026-03-10',
            'riwayat' => [['tanggal_timbang' => '2026-02-10', 'berat_kg' => 9.3, 'naik_tidak' => 'N']],
            'standar_rows' => $this->standarPmkTest,
        ]);
        $this->assertSame(0.0, $outHeight['z_bbu']);
        $this->assertNotNull($outHeight['z_tbu']);
        $this->assertNull($outHeight['z_bbtb']);
        $this->assertSame('warning', $outHeight['meta']['level']);
        $this->assertSame('ANTHROPOMETRY_OUT_OF_TABLE', $outHeight['meta']['code']);

        $overAge = $this->service->evaluasiAntropometri([
            'berat_kg' => 20.0,
            'tinggi_cm' => 115.0,
            'posisi_ukur' => 'berdiri',
            'jenis_kelamin' => 'L',
            'umur_bulan' => 62,
            'tanggal_timbang' => '2026-03-10',
            'standar_rows' => $this->standarPmkTest,
        ]);
        $this->assertNull($overAge['z_bbu']);
        $this->assertNull($overAge['z_tbu']);
        $this->assertNull($overAge['z_bbtb']);
        $this->assertSame('ANTHROPOMETRY_OUT_OF_TABLE', $overAge['meta']['code']);

        $apiResp = $this->service->evaluasiDenganApiResponse([
            'berat_kg' => 8.9,
            'tinggi_cm' => 74.0,
            'posisi_ukur' => 'terlentang',
            'jenis_kelamin' => 'P',
            'umur_bulan' => 12,
            'tanggal_timbang' => '2026-03-10',
            'riwayat' => [['tanggal_timbang' => '2026-02-10', 'berat_kg' => 8.7, 'naik_tidak' => 'N']],
            'standar_rows' => $this->standarPmkTest,
        ]);
        $payload = $apiResp->getData(true);
        $this->assertSame(200, $apiResp->getStatusCode());
        $this->assertTrue($payload['meta']['success']);
        $this->assertSame('ANTHROPOMETRY_OK', $payload['meta']['code']);
        $this->assertNull($payload['errors']);
        $this->assertSame(0, $payload['data']['z_bbu']);
    }
}

<?php

namespace App\Services;

/**
 * Layanan perhitungan antropometri server-side (Permenkes No. 2/2020)
 * untuk verifikasi ulang saat sinkronisasi antrean luring.
 */
class AntropometriService
{
    public function koreksiTinggiCm(float $tinggiCm, int $umurBulan, string $posisiUkur): float
    {
        if ($umurBulan < 24 && $posisiUkur === 'berdiri') {
            return round($tinggiCm + 0.7, 2);
        }

        if ($umurBulan >= 24 && $posisiUkur === 'terlentang') {
            return round($tinggiCm - 0.7, 2);
        }

        return round($tinggiCm, 2);
    }

    public function hitungZScore(?float $nilai, ?float $median, ?float $sdMin1, ?float $sdPlus1): ?float
    {
        if ($nilai === null || $median === null) {
            return null;
        }

        if ($nilai === $median) {
            return 0.0;
        }

        if ($nilai > $median) {
            if ($sdPlus1 === null || $sdPlus1 <= $median) {
                return null;
            }

            return round(($nilai - $median) / ($sdPlus1 - $median), 2, PHP_ROUND_HALF_UP);
        }

        if ($sdMin1 === null || $median <= $sdMin1) {
            return null;
        }

        return round(($nilai - $median) / ($median - $sdMin1), 2, PHP_ROUND_HALF_UP);
    }

    public function evaluasiKenaikanBerat(?int $deltaGram, ?int $kbmGram): string
    {
        if ($deltaGram === null || $kbmGram === null) {
            return 'BELUM';
        }

        return $deltaGram >= $kbmGram ? 'N' : 'T';
    }

    /**
     * @return array{perlu_rujukan: bool, alasan_rujukan: string}
     */
    public function evaluasiPemicuRujukan(bool $duaT, ?float $zBbu, ?float $zBbtb, int $umurBulan, ?int $deltaGram): array
    {
        $alasan = [];

        if ($duaT) {
            $alasan[] = '2T (Tidak Naik 2 Bulan Berturut-turut)';
        }
        if ($zBbu !== null && $zBbu < -3.0) {
            $alasan[] = 'BGM (BB/U < -3 SD)';
        }
        if ($zBbtb !== null && $zBbtb < -2.0) {
            $alasan[] = 'Wasting (BB/TB < -2 SD)';
        }
        if ($umurBulan < 24 && $deltaGram !== null && $deltaGram < -1000) {
            $alasan[] = 'Turun Ekstrem (> 1.000 g pada usia < 24 bulan)';
        }

        return [
            'perlu_rujukan' => count($alasan) > 0,
            'alasan_rujukan' => implode('; ', $alasan),
        ];
    }
}

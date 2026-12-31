<?php

namespace App\Services;

use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

/**
 * Layanan penapisan antropometri server-side (pendekatan linier 1-SD dari tabel
 * Permenkes No. 2/2020, bukan rumus klinis WHO LMS) bersifat pure/stateless
 * untuk verifikasi ulang saat sinkronisasi antrean luring.
 */
class AntropometriService
{
    public const VERSI_STANDAR_DEFAULT = 'Permenkes 2/2020';
    public const UMUR_TRANSISI_BULAN = 24;
    public const UMUR_MAKS_BULAN = 60;
    public const PB_MIN_CM = 45.0;
    public const PB_MAX_CM = 110.0;
    public const TB_MIN_CM = 65.0;
    public const TB_MAX_CM = 120.0;

    private const ALASAN_DUA_T = '2T (Tidak Naik 2 Bulan Berturut-turut)';
    private const ALASAN_BGM = 'BGM (BB/U < -3 SD)';
    private const ALASAN_WASTING = 'Wasting (BB/TB < -2 SD)';
    private const ALASAN_TURUN_EKSTREM = 'Turun Ekstrem (> 1.000 g pada usia < 24 bulan)';

    public function roundHalfUp(?float $value, int $decimals = 2): ?float
    {
        if ($value === null || !is_finite($value)) {
            return null;
        }

        if ($value == 0.0) {
            return 0.0;
        }

        $sign = $value < 0 ? -1 : 1;
        $factor = 10 ** $decimals;
        $rounded = $sign * floor(abs($value) * $factor + 0.5 + 1e-12) / $factor;

        return $rounded == 0.0 ? 0.0 : (float) $rounded;
    }

    public function hitungUmurBulan(?string $tanggalLahir, ?string $tanggalTimbang): ?int
    {
        $lahir = $this->parseIsoDate($tanggalLahir);
        $timbang = $this->parseIsoDate($tanggalTimbang);

        if ($lahir === null || $timbang === null) {
            return null;
        }

        $months = ($timbang['year'] - $lahir['year']) * 12 + ($timbang['month'] - $lahir['month']);
        if ($timbang['day'] < $lahir['day']) {
            $months -= 1;
        }

        return $months < 0 ? null : $months;
    }

    public function koreksiTinggiCm(float $tinggiCm, int $umurBulan, string $posisiUkur): float
    {
        $posisi = strtolower(trim($posisiUkur));

        if ($umurBulan < self::UMUR_TRANSISI_BULAN && $posisi === 'berdiri') {
            return (float) $this->roundHalfUp($tinggiCm + 0.7, 2);
        }

        if ($umurBulan >= self::UMUR_TRANSISI_BULAN && $posisi === 'terlentang') {
            return (float) $this->roundHalfUp($tinggiCm - 0.7, 2);
        }

        return (float) $this->roundHalfUp($tinggiCm, 2);
    }

    public function koreksiTinggiCmSafe(mixed $tinggiCm, ?int $umurBulan, ?string $posisiUkur): ?float
    {
        if ($tinggiCm === null || $tinggiCm === '' || !is_numeric($tinggiCm) || $umurBulan === null || $umurBulan < 0) {
            return null;
        }

        $tinggi = (float) $tinggiCm;
        if (!is_finite($tinggi)) {
            return null;
        }

        return $this->koreksiTinggiCm($tinggi, $umurBulan, (string) ($posisiUkur ?? ''));
    }

    /**
     * @param iterable<int, array<string, mixed>|object> $standarRows
     * @return array<string, mixed>|null
     */
    public function cariBarisStandar(iterable $standarRows, string $indeks, string $jenisKelamin, float $nilaiAcuan): ?array
    {
        if (!is_finite($nilaiAcuan)) {
            return null;
        }

        $targetIndeks = strtoupper(trim($indeks));
        $targetJk = strtoupper(trim($jenisKelamin));
        $isTinggiIndeks = $targetIndeks === 'BB_PB' || $targetIndeks === 'BB_TB';
        $acuan = $isTinggiIndeks ? $this->roundHalfUp($nilaiAcuan, 1) : $nilaiAcuan;

        if ($acuan === null) {
            return null;
        }

        $exactMatch = null;
        $nearestHalfMatch = null;
        $nearestDiff = INF;

        foreach ($standarRows as $rawRow) {
            $row = $this->normalizeRow($rawRow);
            if ($row === null) {
                continue;
            }

            if (
                strtoupper(trim((string) ($row['indeks'] ?? ''))) !== $targetIndeks ||
                strtoupper(trim((string) ($row['jenis_kelamin'] ?? ''))) !== $targetJk
            ) {
                continue;
            }

            if (!isset($row['nilai_acuan']) || !is_numeric($row['nilai_acuan'])) {
                continue;
            }

            $rowAcuan = $isTinggiIndeks
                ? $this->roundHalfUp((float) $row['nilai_acuan'], 1)
                : (float) $row['nilai_acuan'];

            if ($rowAcuan === null) {
                continue;
            }

            if ($rowAcuan === $acuan) {
                $exactMatch = $row;
                break;
            }

            if ($isTinggiIndeks) {
                $diff = abs($rowAcuan - $acuan);
                if ($diff <= 0.25 + 1e-9) {
                    if (
                        $diff < $nearestDiff - 1e-9 ||
                        (abs($diff - $nearestDiff) <= 1e-9 &&
                            $nearestHalfMatch !== null &&
                            $rowAcuan > (float) $nearestHalfMatch['nilai_acuan'])
                    ) {
                        $nearestDiff = $diff;
                        $nearestHalfMatch = $row;
                    }
                }
            }
        }

        return $exactMatch ?? $nearestHalfMatch;
    }

    // shortcut: pendekatan linier 1-SD & tabel BB/PB-BB/TB step 0.5 cm untuk skrining awal posyandu; gunakan rumus WHO LMS step 0.1 cm bila ditingkatkan ke evaluasi klinis.
    public function hitungZScore(?float $nilai, ?float $median, ?float $sdMin1, ?float $sdPlus1): ?float
    {
        if ($nilai === null || $median === null || !is_finite($nilai) || !is_finite($median)) {
            return null;
        }

        if ($nilai == $median) {
            return 0.0;
        }

        if ($nilai > $median) {
            if ($sdPlus1 === null || !is_finite($sdPlus1) || $sdPlus1 <= $median) {
                return null;
            }

            return $this->roundHalfUp(($nilai - $median) / ($sdPlus1 - $median), 2);
        }

        if ($sdMin1 === null || !is_finite($sdMin1) || $median <= $sdMin1) {
            return null;
        }

        return $this->roundHalfUp(($nilai - $median) / ($median - $sdMin1), 2);
    }

    public function tentukanKategoriBbu(?float $zBbu): ?string
    {
        if ($zBbu === null || !is_finite($zBbu)) {
            return null;
        }

        if ($zBbu < -3.0) {
            return 'Berat badan sangat kurang';
        }
        if ($zBbu < -2.0) {
            return 'Berat badan kurang';
        }
        if ($zBbu <= 1.0) {
            return 'Berat badan normal';
        }

        return 'Risiko berat badan lebih';
    }

    public function tentukanKategoriTbu(?float $zTbu): ?string
    {
        if ($zTbu === null || !is_finite($zTbu)) {
            return null;
        }

        if ($zTbu < -3.0) {
            return 'Sangat pendek';
        }
        if ($zTbu < -2.0) {
            return 'Pendek';
        }
        if ($zTbu <= 3.0) {
            return 'Normal';
        }

        return 'Tinggi';
    }

    public function tentukanKategoriBbtb(?float $zBbtb): ?string
    {
        if ($zBbtb === null || !is_finite($zBbtb)) {
            return null;
        }

        if ($zBbtb < -3.0) {
            return 'Gizi buruk';
        }
        if ($zBbtb < -2.0) {
            return 'Gizi kurang';
        }
        if ($zBbtb <= 1.0) {
            return 'Gizi baik';
        }
        if ($zBbtb <= 2.0) {
            return 'Berisiko gizi lebih';
        }
        if ($zBbtb <= 3.0) {
            return 'Gizi lebih';
        }

        return 'Obesitas';
    }

    public function evaluasiKenaikanBerat(?int $deltaGram, ?int $kbmGram): string
    {
        if ($deltaGram === null || $kbmGram === null) {
            return 'BELUM';
        }

        return $deltaGram >= $kbmGram ? 'N' : 'T';
    }

    /**
     * @param iterable<int, array<string, mixed>|object> $riwayat
     * @param iterable<int, array<string, mixed>|object> $standarRows
     * @return array{naik_tidak: string, dua_t: bool, selisih_gram: ?int, kbm_gram: ?int, previous_found: bool}
     */
    public function evaluasiRiwayatKenaikan(
        ?float $beratKg,
        ?string $tanggalTimbang,
        ?int $umurBulan,
        string $jenisKelamin,
        iterable $riwayat = [],
        iterable $standarRows = []
    ): array {
        $rows = $this->toArrayList($standarRows);
        $history = $this->toArrayList($riwayat);
        $kbmGram = $this->resolveKbmGram($rows, $jenisKelamin, $umurBulan);
        $currentDate = $this->parseIsoDate($tanggalTimbang);

        if ($currentDate === null || $beratKg === null || !is_finite($beratKg) || $beratKg <= 0 || count($history) === 0) {
            return [
                'naik_tidak' => 'BELUM',
                'dua_t' => false,
                'selisih_gram' => null,
                'kbm_gram' => $kbmGram,
                'previous_found' => false,
            ];
        }

        $targetPrevYm = $this->prevYearMonthKey($currentDate);
        $currentCompareKey = $this->dateCompareKey($currentDate);
        $prevMatch = $this->findLatestInMonth($history, $targetPrevYm, $currentCompareKey);

        if ($prevMatch === null) {
            return [
                'naik_tidak' => 'BELUM',
                'dua_t' => false,
                'selisih_gram' => null,
                'kbm_gram' => $kbmGram,
                'previous_found' => false,
            ];
        }

        $prevItem = $prevMatch['item'];
        if (!isset($prevItem['berat_kg']) || !is_numeric($prevItem['berat_kg']) || (float) $prevItem['berat_kg'] <= 0) {
            return [
                'naik_tidak' => 'BELUM',
                'dua_t' => false,
                'selisih_gram' => null,
                'kbm_gram' => $kbmGram,
                'previous_found' => false,
            ];
        }

        $prevBerat = (float) $prevItem['berat_kg'];
        $selisihGram = (int) round(($beratKg - $prevBerat) * 1000);

        if ($kbmGram === null) {
            return [
                'naik_tidak' => 'BELUM',
                'dua_t' => false,
                'selisih_gram' => $selisihGram,
                'kbm_gram' => null,
                'previous_found' => true,
            ];
        }

        $naikTidak = $this->evaluasiKenaikanBerat($selisihGram, $kbmGram);
        $duaT = false;

        if ($naikTidak === 'T') {
            $explicitPrevStatus = $prevItem['naik_tidak'] ?? ($prevItem['status_gizi']['naik_tidak'] ?? null);

            if (in_array($explicitPrevStatus, ['N', 'T', 'BELUM'], true)) {
                $duaT = $explicitPrevStatus === 'T';
            } else {
                $targetPrev2Ym = $this->prevYearMonthKey($prevMatch['parsedDate']);
                $prev2Match = $this->findLatestInMonth($history, $targetPrev2Ym, $this->dateCompareKey($prevMatch['parsedDate']));
                if ($prev2Match !== null) {
                    $prev2Item = $prev2Match['item'];
                    $prevUmur = isset($prevItem['umur_bulan']) && is_numeric($prevItem['umur_bulan'])
                        ? (int) $prevItem['umur_bulan']
                        : ($umurBulan !== null && $umurBulan > 0 ? $umurBulan - 1 : null);
                    $prevKbm = $this->resolveKbmGram($rows, $jenisKelamin, $prevUmur);

                    if (
                        isset($prev2Item['berat_kg']) &&
                        is_numeric($prev2Item['berat_kg']) &&
                        (float) $prev2Item['berat_kg'] > 0 &&
                        $prevKbm !== null
                    ) {
                        $prevDelta = (int) round(($prevBerat - (float) $prev2Item['berat_kg']) * 1000);
                        $duaT = $this->evaluasiKenaikanBerat($prevDelta, $prevKbm) === 'T';
                    }
                }
            }
        }

        return [
            'naik_tidak' => $naikTidak,
            'dua_t' => $duaT,
            'selisih_gram' => $selisihGram,
            'kbm_gram' => $kbmGram,
            'previous_found' => true,
        ];
    }

    /**
     * @return array{perlu_rujukan: bool, alasan_rujukan: string}
     */
    public function evaluasiPemicuRujukan(bool $duaT, ?float $zBbu, ?float $zBbtb, int $umurBulan, ?int $deltaGram): array
    {
        $alasan = [];

        if ($duaT) {
            $alasan[] = self::ALASAN_DUA_T;
        }
        if ($zBbu !== null && $zBbu < -3.0) {
            $alasan[] = self::ALASAN_BGM;
        }
        if ($zBbtb !== null && $zBbtb < -2.0) {
            $alasan[] = self::ALASAN_WASTING;
        }
        if ($umurBulan < self::UMUR_TRANSISI_BULAN && $deltaGram !== null && $deltaGram < -1000) {
            $alasan[] = self::ALASAN_TURUN_EKSTREM;
        }

        return [
            'perlu_rujukan' => count($alasan) > 0,
            'alasan_rujukan' => implode('; ', $alasan),
        ];
    }

    /**
     * Mesin evaluasi antropometri terpadu (pure/stateless) untuk verifikasi server.
     *
     * @param array<string, mixed> $input
     * @return array<string, mixed>
     */
    public function evaluasiAntropometri(array $input): array
    {
        $beratRaw = $input['berat_kg'] ?? null;
        $tinggiRaw = $input['tinggi_cm'] ?? null;
        $posisiUkur = (string) ($input['posisi_ukur'] ?? 'terlentang');
        $jenisKelamin = strtoupper(trim((string) ($input['jenis_kelamin'] ?? '')));
        $tanggalLahir = isset($input['tanggal_lahir']) ? (string) $input['tanggal_lahir'] : null;
        $tanggalTimbang = isset($input['tanggal_timbang']) ? (string) $input['tanggal_timbang'] : null;
        $umurInput = $input['umur_bulan'] ?? null;
        $riwayat = is_iterable($input['riwayat'] ?? null) ? $input['riwayat'] : [];
        $standarRows = is_iterable($input['standar_rows'] ?? null) ? $this->toArrayList($input['standar_rows']) : [];
        $versiStandarInput = isset($input['versi_standar']) ? (string) $input['versi_standar'] : null;

        $umurBulan = ($umurInput !== null && is_numeric($umurInput))
            ? (int) $umurInput
            : $this->hitungUmurBulan($tanggalLahir, $tanggalTimbang);

        $tinggiKoreksiCm = $this->koreksiTinggiCmSafe($tinggiRaw, $umurBulan, $posisiUkur);
        $beratKg = ($beratRaw !== null && $beratRaw !== '' && is_numeric($beratRaw) && is_finite((float) $beratRaw))
            ? (float) $beratRaw
            : null;

        $warnings = [];
        $catatan = [];
        $isStandarEmpty = count($standarRows) === 0;

        if ($isStandarEmpty) {
            $warnings[] = [
                'level' => 'warning',
                'code' => 'STANDAR_CACHE_EMPTY',
                'message' => 'Tabel standar antropometri belum tersedia secara lokal; Z-score tidak dapat dihitung.',
            ];
            $catatan[] = 'status tidak dapat dihitung';
        }

        $isUmurValid = $umurBulan !== null && $umurBulan >= 0 && $umurBulan <= self::UMUR_MAKS_BULAN;
        $isUnder24 = $umurBulan !== null && $umurBulan < self::UMUR_TRANSISI_BULAN;

        $zBbu = null;
        $zTbu = null;
        $zBbtb = null;
        $outOfTable = false;
        $versiStandar = $versiStandarInput ?? self::VERSI_STANDAR_DEFAULT;

        if (!$isStandarEmpty) {
            if (!$isUmurValid) {
                $outOfTable = true;
                $catatan[] = 'umur di luar rentang standar (0-60 bulan)';
            } elseif ($jenisKelamin !== 'L' && $jenisKelamin !== 'P') {
                $outOfTable = true;
                $catatan[] = 'jenis kelamin tidak valid untuk tabel standar';
            } else {
                $rowBbu = $this->cariBarisStandar($standarRows, 'BB_U', $jenisKelamin, (float) $umurBulan);
                if ($rowBbu !== null && $beratKg !== null) {
                    $zBbu = $this->hitungZScore(
                        $beratKg,
                        $this->toFloat($rowBbu['median'] ?? null),
                        $this->toFloat($rowBbu['sd_min1'] ?? null),
                        $this->toFloat($rowBbu['sd_plus1'] ?? null)
                    );
                    if ($versiStandarInput === null && !empty($rowBbu['versi'])) {
                        $versiStandar = (string) $rowBbu['versi'];
                    }
                } else {
                    $outOfTable = true;
                }

                $indeksTbu = $isUnder24 ? 'PB_U' : 'TB_U';
                $rowTbu = $this->cariBarisStandar($standarRows, $indeksTbu, $jenisKelamin, (float) $umurBulan);
                if ($rowTbu !== null && $tinggiKoreksiCm !== null) {
                    $zTbu = $this->hitungZScore(
                        $tinggiKoreksiCm,
                        $this->toFloat($rowTbu['median'] ?? null),
                        $this->toFloat($rowTbu['sd_min1'] ?? null),
                        $this->toFloat($rowTbu['sd_plus1'] ?? null)
                    );
                    if ($versiStandarInput === null && !empty($rowTbu['versi'])) {
                        $versiStandar = (string) $rowTbu['versi'];
                    }
                } else {
                    $outOfTable = true;
                }

                $indeksBbtb = $isUnder24 ? 'BB_PB' : 'BB_TB';
                $minCm = $isUnder24 ? self::PB_MIN_CM : self::TB_MIN_CM;
                $maxCm = $isUnder24 ? self::PB_MAX_CM : self::TB_MAX_CM;
                $isTinggiInRange = $tinggiKoreksiCm !== null && $tinggiKoreksiCm >= $minCm && $tinggiKoreksiCm <= $maxCm;

                if (!$isTinggiInRange) {
                    $outOfTable = true;
                    $catatan[] = $isUnder24 ? 'BB/PB tidak dapat dihitung' : 'BB/TB tidak dapat dihitung';
                } else {
                    $rowBbtb = $this->cariBarisStandar($standarRows, $indeksBbtb, $jenisKelamin, $tinggiKoreksiCm);
                    if ($rowBbtb !== null && $beratKg !== null) {
                        $zBbtb = $this->hitungZScore(
                            $beratKg,
                            $this->toFloat($rowBbtb['median'] ?? null),
                            $this->toFloat($rowBbtb['sd_min1'] ?? null),
                            $this->toFloat($rowBbtb['sd_plus1'] ?? null)
                        );
                        if ($versiStandarInput === null && !empty($rowBbtb['versi'])) {
                            $versiStandar = (string) $rowBbtb['versi'];
                        }
                    } else {
                        $outOfTable = true;
                        $catatan[] = $isUnder24 ? 'BB/PB tidak dapat dihitung' : 'BB/TB tidak dapat dihitung';
                    }
                }
            }

            if ($outOfTable) {
                $warnings[] = [
                    'level' => 'warning',
                    'code' => 'ANTHROPOMETRY_OUT_OF_TABLE',
                    'message' => 'Sebagian atau seluruh indeks berada di luar rentang tabel Permenkes 2/2020.',
                ];
            }
        }

        $kategoriBbu = $this->tentukanKategoriBbu($zBbu);
        $kategoriTbu = $this->tentukanKategoriTbu($zTbu);
        $kategoriBbtb = $this->tentukanKategoriBbtb($zBbtb);
        $bgm = $zBbu !== null && $zBbu < -3.0;

        $kenaikan = $this->evaluasiRiwayatKenaikan(
            $beratKg,
            $tanggalTimbang,
            $umurBulan,
            $jenisKelamin,
            $riwayat,
            $standarRows
        );

        if ($kenaikan['naik_tidak'] === 'BELUM') {
            $warnings[] = [
                'level' => 'warning',
                'code' => 'NO_PREVIOUS_MONTH_HISTORY',
                'message' => 'Riwayat penimbangan tepat 1 bulan kalender sebelumnya atau KBM tidak tersedia.',
            ];
            $catatan[] = 'riwayat belum ada';
        }

        $deltaUntukRujukan = $kenaikan['naik_tidak'] === 'BELUM' ? null : $kenaikan['selisih_gram'];
        $rujukan = $this->evaluasiPemicuRujukan(
            $kenaikan['dua_t'],
            $zBbu,
            $zBbtb,
            $umurBulan ?? 0,
            $deltaUntukRujukan
        );

        $primaryWarning = $warnings[0] ?? null;

        return [
            'umur_bulan' => $umurBulan,
            'tinggi_koreksi_cm' => $tinggiKoreksiCm,
            'z_bbu' => $zBbu,
            'z_tbu' => $zTbu,
            'z_bbtb' => $zBbtb,
            'kategori_bbu' => $kategoriBbu,
            'kategori_tbu' => $kategoriTbu,
            'kategori_bbtb' => $kategoriBbtb,
            'naik_tidak' => $kenaikan['naik_tidak'],
            'dua_t' => $kenaikan['dua_t'],
            'bgm' => $bgm,
            'selisih_gram' => $kenaikan['selisih_gram'],
            'kbm_gram' => $kenaikan['kbm_gram'],
            'perlu_rujukan' => $rujukan['perlu_rujukan'],
            'alasan_rujukan' => $rujukan['alasan_rujukan'],
            'versi_standar' => $versiStandar,
            'catatan' => $catatan,
            'meta' => [
                'success' => true,
                'http_status' => 200,
                'level' => $primaryWarning['level'] ?? 'info',
                'code' => $primaryWarning['code'] ?? 'ANTHROPOMETRY_OK',
                'message' => $primaryWarning['message'] ?? 'Perhitungan status gizi Permenkes 2/2020 berhasil.',
                'warnings' => $warnings,
            ],
        ];
    }

    /**
     * Membungkus hasil evaluasi ke envelope standar App\Support\ApiResponse::success(...).
     *
     * @param array<string, mixed> $input
     */
    public function evaluasiDenganApiResponse(array $input): JsonResponse
    {
        $hasil = $this->evaluasiAntropometri($input);
        $meta = $hasil['meta'];

        return ApiResponse::success(
            $hasil,
            (string) $meta['code'],
            (string) $meta['message'],
            200,
            [
                'level' => $meta['level'],
                'warnings' => $meta['warnings'],
            ]
        );
    }

    /**
     * @return array{year: int, month: int, day: int}|null
     */
    private function parseIsoDate(?string $dateValue): ?array
    {
        if ($dateValue === null) {
            return null;
        }

        if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})/', trim($dateValue), $matches)) {
            return null;
        }

        $year = (int) $matches[1];
        $month = (int) $matches[2];
        $day = (int) $matches[3];

        if (!checkdate($month, $day, $year)) {
            return null;
        }

        return [
            'year' => $year,
            'month' => $month,
            'day' => $day,
        ];
    }

    /**
     * @param array{year: int, month: int, day: int} $dateObj
     */
    private function toYearMonthKey(array $dateObj): string
    {
        return sprintf('%04d-%02d', $dateObj['year'], $dateObj['month']);
    }

    /**
     * @param array{year: int, month: int, day: int} $dateObj
     */
    private function prevYearMonthKey(array $dateObj): string
    {
        if ($dateObj['month'] === 1) {
            return sprintf('%04d-12', $dateObj['year'] - 1);
        }

        return sprintf('%04d-%02d', $dateObj['year'], $dateObj['month'] - 1);
    }

    /**
     * @param array{year: int, month: int, day: int} $dateObj
     */
    private function dateCompareKey(array $dateObj): string
    {
        return sprintf('%04d%02d%02d', $dateObj['year'], $dateObj['month'], $dateObj['day']);
    }

    /**
     * @param array<int, array<string, mixed>|object> $standarRows
     */
    private function resolveKbmGram(array $standarRows, string $jenisKelamin, ?int $umurBulan): ?int
    {
        if ($umurBulan === null || $umurBulan < 0) {
            return null;
        }

        $kbmRow = $this->cariBarisStandar($standarRows, 'KBM', $jenisKelamin, (float) $umurBulan);
        if ($kbmRow !== null && isset($kbmRow['kbm_gram']) && is_numeric($kbmRow['kbm_gram'])) {
            return (int) round((float) $kbmRow['kbm_gram']);
        }

        $bbuRow = $this->cariBarisStandar($standarRows, 'BB_U', $jenisKelamin, (float) $umurBulan);
        if ($bbuRow !== null && isset($bbuRow['kbm_gram']) && is_numeric($bbuRow['kbm_gram'])) {
            return (int) round((float) $bbuRow['kbm_gram']);
        }

        return null;
    }

    /**
     * @param array<int, array<string, mixed>|object> $riwayat
     * @return array{item: array<string, mixed>, parsedDate: array{year: int, month: int, day: int}}|null
     */
    private function findLatestInMonth(array $riwayat, string $targetYm, string $maxCompareKey): ?array
    {
        $latest = null;

        foreach ($riwayat as $rawItem) {
            $item = $this->normalizeRow($rawItem);
            if ($item === null) {
                continue;
            }

            $parsedDate = $this->parseIsoDate(isset($item['tanggal_timbang']) ? (string) $item['tanggal_timbang'] : null);
            if ($parsedDate === null) {
                continue;
            }

            $itemKey = $this->dateCompareKey($parsedDate);
            if ($itemKey > $maxCompareKey) {
                continue;
            }

            if ($this->toYearMonthKey($parsedDate) !== $targetYm) {
                continue;
            }

            if ($latest === null) {
                $latest = ['item' => $item, 'parsedDate' => $parsedDate];
                continue;
            }

            $latestKey = $this->dateCompareKey($latest['parsedDate']);
            if ($itemKey > $latestKey) {
                $latest = ['item' => $item, 'parsedDate' => $parsedDate];
            } elseif ($itemKey === $latestKey) {
                $itemCreated = (string) ($item['dibuat_pada'] ?? '');
                $latestCreated = (string) ($latest['item']['dibuat_pada'] ?? '');
                if ($itemCreated >= $latestCreated) {
                    $latest = ['item' => $item, 'parsedDate' => $parsedDate];
                }
            }
        }

        return $latest;
    }

    /**
     * @param iterable<int, array<string, mixed>|object> $items
     * @return array<int, array<string, mixed>|object>
     */
    private function toArrayList(iterable $items): array
    {
        if (is_array($items)) {
            return array_values($items);
        }

        $result = [];
        foreach ($items as $item) {
            $result[] = $item;
        }

        return $result;
    }

    /**
     * @param array<string, mixed>|object $row
     * @return array<string, mixed>|null
     */
    private function normalizeRow(mixed $row): ?array
    {
        if (is_array($row)) {
            return $row;
        }

        if (is_object($row)) {
            return get_object_vars($row);
        }

        return null;
    }

    private function toFloat(mixed $value): ?float
    {
        if ($value === null || $value === '' || !is_numeric($value)) {
            return null;
        }

        $floatVal = (float) $value;

        return is_finite($floatVal) ? $floatVal : null;
    }
}

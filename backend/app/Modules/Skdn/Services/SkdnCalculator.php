<?php

namespace App\Modules\Skdn\Services;

use App\Services\AntropometriService;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Kalkulator agregat bulanan SKDN (S, K, D, N, D/S %, N/D %) tanpa paparan data pribadi/NIK.
 * Logika perhitungan diselaraskan 100% dengan frontend/src/engine/skdn.js.
 */
class SkdnCalculator
{
    public function __construct(
        private readonly AntropometriService $antropometri
    ) {}

    /**
     * Menghitung agregat SKDN satu posyandu untuk periode YYYY-MM.
     *
     * @return array{
     *     posyandu_id: int,
     *     posyandu_nama: string,
     *     periode: string,
     *     s: int,
     *     k: int,
     *     d: int,
     *     n: int,
     *     ds_persen: float,
     *     nd_persen: float,
     *     sudah_diekspor: bool,
     *     terakhir_ekspor_pada: ?string
     * }
     */
    public function hitungUntukPosyandu(int $posyanduId, string $periode, ?string $posyanduNama = null): array
    {
        $endOfMonth = $this->endOfMonthIso($periode);

        $namaPosyandu = $posyanduNama ?? (string) (DB::table('posyandu')
            ->where('posyandu_id', $posyanduId)
            ->value('nama') ?? "Posyandu #{$posyanduId}");

        $balitaRows = DB::table('balita')
            ->where('posyandu_id', $posyanduId)
            ->get(['balita_id', 'tanggal_lahir', 'punya_kms']);

        $eligibleBalitaIds = [];
        $kCount = 0;

        foreach ($balitaRows as $balita) {
            $umurBulan = $this->antropometri->hitungUmurBulan((string) $balita->tanggal_lahir, $endOfMonth);
            if ($umurBulan === null || $umurBulan > AntropometriService::UMUR_MAKS_BULAN) {
                continue;
            }

            $eligibleBalitaIds[] = (string) $balita->balita_id;
            if ((bool) $balita->punya_kms) {
                $kCount++;
            }
        }

        $sCount = count($eligibleBalitaIds);
        $dCount = 0;
        $nCount = 0;

        if ($sCount > 0) {
            $startDate = "{$periode}-01";

            $timbangRows = DB::table('penimbangan as p')
                ->leftJoin('status_gizi as sg', 'sg.penimbangan_id', '=', 'p.penimbangan_id')
                ->whereIn('p.balita_id', $eligibleBalitaIds)
                ->where('p.tanggal_timbang', '>=', $startDate)
                ->where('p.tanggal_timbang', '<=', $endOfMonth)
                ->orderBy('p.tanggal_timbang')
                ->orderBy('p.dibuat_pada')
                ->orderBy('p.penimbangan_id')
                ->get([
                    'p.balita_id',
                    'sg.naik_tidak',
                ]);

            $latestStatusByBalita = [];
            foreach ($timbangRows as $row) {
                $latestStatusByBalita[(string) $row->balita_id] = $row->naik_tidak !== null
                    ? strtoupper(trim((string) $row->naik_tidak))
                    : null;
            }

            $dCount = count($latestStatusByBalita);
            foreach ($latestStatusByBalita as $statusNaik) {
                if ($statusNaik === 'N') {
                    $nCount++;
                }
            }
        }

        $exportLog = $this->findLatestExportLog($posyanduId, $periode);

        return [
            'posyandu_id' => $posyanduId,
            'posyandu_nama' => $namaPosyandu,
            'periode' => $periode,
            's' => $sCount,
            'k' => $kCount,
            'd' => $dCount,
            'n' => $nCount,
            'ds_persen' => $this->hitungPersen($dCount, $sCount),
            'nd_persen' => $this->hitungPersen($nCount, $dCount),
            'sudah_diekspor' => $exportLog !== null,
            'terakhir_ekspor_pada' => $exportLog?->waktu,
        ];
    }

    /**
     * Menggabungkan agregat beberapa posyandu (untuk ringkasan Bidan Desa).
     *
     * @param  array<int, array<string, mixed>>  $posyanduSummaries
     * @return array{
     *     periode: string,
     *     s: int,
     *     k: int,
     *     d: int,
     *     n: int,
     *     ds_persen: float,
     *     nd_persen: float
     * }
     */
    public function gabungkan(array $posyanduSummaries, string $periode): array
    {
        $s = 0;
        $k = 0;
        $d = 0;
        $n = 0;

        foreach ($posyanduSummaries as $row) {
            $s += (int) ($row['s'] ?? 0);
            $k += (int) ($row['k'] ?? 0);
            $d += (int) ($row['d'] ?? 0);
            $n += (int) ($row['n'] ?? 0);
        }

        return [
            'periode' => $periode,
            's' => $s,
            'k' => $k,
            'd' => $d,
            'n' => $n,
            'ds_persen' => $this->hitungPersen($d, $s),
            'nd_persen' => $this->hitungPersen($n, $d),
        ];
    }

    public function hitungPersen(int $numerator, int $denominator): float
    {
        if ($denominator <= 0) {
            return 0.0;
        }

        return (float) $this->antropometri->roundHalfUp(($numerator / $denominator) * 100.0, 1);
    }

    public function endOfMonthIso(string $periode): string
    {
        return CarbonImmutable::createFromFormat('Y-m-d', "{$periode}-01", 'Asia/Jakarta')
            ->endOfMonth()
            ->format('Y-m-d');
    }

    private function findLatestExportLog(int $posyanduId, string $periode): ?object
    {
        $scopedObjekId = "{$posyanduId}:{$periode}";

        return DB::table('jejak_audit')
            ->where('jenis_aksi', 'ekspor_rekap_skdn')
            ->where(static function ($q) use ($scopedObjekId, $periode): void {
                $q->where('objek_id', $scopedObjekId)
                    ->orWhere('objek_id', $periode);
            })
            ->orderByDesc('waktu')
            ->first(['audit_id', 'waktu']);
    }
}

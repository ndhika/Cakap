<?php

namespace App\Modules\Skdn\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Audit\Services\AuditLogger;
use App\Modules\Auth\Models\Pengguna;
use App\Modules\Skdn\Services\SkdnCalculator;
use App\Support\ApiResponse;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SkdnController extends Controller
{
    public function __construct(
        private readonly SkdnCalculator $calculator
    ) {}

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'periode' => ['nullable', 'string', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'posyandu_id' => ['nullable', 'integer'],
        ]);

        $periode = $validated['periode'] ?? CarbonImmutable::now('Asia/Jakarta')->format('Y-m');
        $requestedPosyanduId = isset($validated['posyandu_id']) ? (int) $validated['posyandu_id'] : null;

        $resolved = $this->resolveAuthorizedPosyandu($request->user(), $requestedPosyanduId);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $posyanduSummaries = array_map(
            fn (object $pos): array => $this->calculator->hitungUntukPosyandu(
                (int) $pos->posyandu_id,
                $periode,
                (string) $pos->nama
            ),
            $resolved
        );

        $ringkasan = $this->calculator->gabungkan($posyanduSummaries, $periode);
        $sudahDieksporSemua = $posyanduSummaries !== []
            && count(array_filter($posyanduSummaries, static fn (array $r): bool => $r['sudah_diekspor'])) === count($posyanduSummaries);

        return ApiResponse::success(
            [
                'periode' => $periode,
                'ringkasan' => $ringkasan,
                'posyandu' => $posyanduSummaries,
                'sudah_diekspor' => $sudahDieksporSemua,
            ],
            'SKDN_SUMMARY_LOADED',
            'Rekap agregat bulanan SKDN berhasil dimuat.',
            200
        );
    }

    public function export(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'periode' => ['required', 'string', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'format' => ['required', 'string', 'in:pdf,xlsx'],
            'posyandu_id' => ['nullable', 'integer'],
        ]);

        /** @var Pengguna $user */
        $user = $request->user();
        $periode = $validated['periode'];
        $format = $validated['format'];
        $requestedPosyanduId = isset($validated['posyandu_id']) ? (int) $validated['posyandu_id'] : null;

        $resolved = $this->resolveAuthorizedPosyandu($user, $requestedPosyanduId);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }

        $posyanduSummaries = array_map(
            fn (object $pos): array => $this->calculator->hitungUntukPosyandu(
                (int) $pos->posyandu_id,
                $periode,
                (string) $pos->nama
            ),
            $resolved
        );

        $ringkasan = $this->calculator->gabungkan($posyanduSummaries, $periode);

        $singlePosyandu = count($resolved) === 1 ? $resolved[0] : null;
        $posyanduIdForAudit = $singlePosyandu ? (int) $singlePosyandu->posyandu_id : null;
        $posyanduLabel = $singlePosyandu
            ? (string) $singlePosyandu->nama
            : 'Seluruh Posyandu Binaan';

        $objekId = $posyanduIdForAudit !== null
            ? "{$posyanduIdForAudit}:{$periode}"
            : "bidan-{$user->pengguna_id}:{$periode}";

        $detail = sprintf(
            'Ekspor SKDN %s periode %s (%s) S=%d, K=%d, D=%d, N=%d, D/S=%.1f%%, N/D=%.1f%%.',
            $posyanduLabel,
            $periode,
            strtoupper($format),
            $ringkasan['s'],
            $ringkasan['k'],
            $ringkasan['d'],
            $ringkasan['n'],
            $ringkasan['ds_persen'],
            $ringkasan['nd_persen']
        );

        $audit = AuditLogger::record(
            (int) $user->pengguna_id,
            'ekspor_rekap_skdn',
            'RekapSkdn',
            $objekId,
            $detail
        );

        // Jika bidan mengekspor rekap gabungan seluruh posyandu binaannya, tandai tiap posyandu juga di respons.
        $exportedAt = $audit->waktu;
        $posyanduUpdated = array_map(static fn (array $row): array => [
            ...$row,
            'sudah_diekspor' => true,
            'terakhir_ekspor_pada' => $exportedAt,
        ], $posyanduSummaries);

        return ApiResponse::success(
            [
                'audit_id' => $audit->audit_id,
                'periode' => $periode,
                'format' => $format,
                'posyandu_id' => $posyanduIdForAudit,
                'posyandu_nama' => $posyanduLabel,
                'ringkasan' => $ringkasan,
                'posyandu' => $posyanduUpdated,
                'diekspor_pada' => $exportedAt,
            ],
            'SKDN_EXPORTED',
            'Rekap agregat bulanan SKDN berhasil diekspor dan dicatat pada jejak audit.',
            200
        );
    }

    /**
     * Memastikan isolasi wilayah posyandu untuk kader dan bidan.
     *
     * @return array<int, object>|JsonResponse
     */
    private function resolveAuthorizedPosyandu(Pengguna $user, ?int $requestedPosyanduId): array|JsonResponse
    {
        if ($user->peran === 'kader') {
            $ownId = (int) $user->posyandu_id;
            if ($requestedPosyanduId !== null && $requestedPosyanduId !== $ownId) {
                return ApiResponse::error(
                    'FORBIDDEN_ACCESS',
                    'Akses ditolak: kader hanya dapat mengakses rekap SKDN posyandu miliknya sendiri.',
                    403
                );
            }

            $row = DB::table('posyandu')
                ->where('posyandu_id', $ownId)
                ->first(['posyandu_id', 'nama', 'desa', 'rw']);

            if (! $row) {
                return ApiResponse::error(
                    'RESOURCE_NOT_FOUND',
                    'Data posyandu tidak ditemukan.',
                    404
                );
            }

            return [$row];
        }

        // Peran bidan: hanya posyandu binaannya
        $query = DB::table('posyandu')
            ->where('bidan_pembina_id', $user->pengguna_id)
            ->orderBy('posyandu_id');

        if ($requestedPosyanduId !== null) {
            $query->where('posyandu_id', $requestedPosyanduId);
        }

        $rows = $query->get(['posyandu_id', 'nama', 'desa', 'rw'])->all();

        if ($requestedPosyanduId !== null && $rows === []) {
            return ApiResponse::error(
                'FORBIDDEN_ACCESS',
                'Akses ditolak: posyandu yang diminta bukan merupakan posyandu binaan Anda.',
                403
            );
        }

        return $rows;
    }
}

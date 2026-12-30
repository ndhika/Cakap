<?php

declare(strict_types=1);

namespace App\Modules\Rujukan\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Rujukan\Requests\ShareRujukanRequest;
use App\Services\MockWhatsappService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class RujukanShareController extends Controller
{
    public function __construct(private readonly MockWhatsappService $waService)
    {
    }

    public function __invoke(ShareRujukanRequest $request, string $id): JsonResponse
    {
        $rujukan = $this->findRujukan($id);

        if (! $rujukan) {
            return ApiResponse::error(
                'REFERRAL_NOT_FOUND',
                'Tiket rujukan tidak ditemukan.',
                404
            );
        }

        if (! $this->canAccessPosyandu($request->user()?->posyandu_id, $rujukan->posyandu_id)) {
            return ApiResponse::error(
                'FORBIDDEN_POSYANDU',
                'Anda tidak memiliki akses untuk membagikan tiket dari posyandu lain.',
                403
            );
        }

        $qrPayload = $this->buildQrPayload($rujukan);

        if ($request->metode() === 'qr_luring') {
            return $this->respondWithStatus(
                $rujukan,
                $qrPayload,
                'qr_luring',
                Carbon::now()->toIso8601String(),
                'REFERRAL_SHARED_QR',
                'Tiket siap dipindai melalui QR Code luring.',
                null
            );
        }

        $pesanRingkas = $this->formatPesanRingkas($qrPayload);
        $hasilWa = $this->waService->kirimTiketRujukan(
            $rujukan->kode_tiket,
            $request->teleponWali() ?? $rujukan->telepon_wali_db,
            $pesanRingkas,
            $request->simulasiGagal()
        );

        $isTerkirim = $hasilWa['status_kirim'] === 'terkirim';

        return $this->respondWithStatus(
            $rujukan,
            $qrPayload,
            $hasilWa['status_kirim'],
            $hasilWa['dikirim_pada'],
            $isTerkirim ? 'REFERRAL_SHARED_WA' : 'REFERRAL_WA_FALLBACK_QR',
            $isTerkirim
                ? 'Simulasi pengiriman tiket melalui WhatsApp berhasil dicatat.'
                : 'Simulasi WhatsApp gagal atau nomor wali kosong. Gunakan QR Code luring atau kirim ulang.',
            $pesanRingkas
        );
    }

    private function findRujukan(string $rujukanId): ?object
    {
        return DB::table('rujukan')
            ->join('balita', 'balita.balita_id', '=', 'rujukan.balita_id')
            ->join('penimbangan', 'penimbangan.penimbangan_id', '=', 'rujukan.penimbangan_id')
            ->leftJoin('wali', 'wali.wali_id', '=', 'balita.wali_id')
            ->where('rujukan.rujukan_id', $rujukanId)
            ->select([
                'rujukan.rujukan_id',
                'rujukan.kode_tiket',
                'rujukan.alasan',
                'balita.posyandu_id',
                'balita.nama as nama_balita',
                'penimbangan.umur_bulan',
                'wali.telepon as telepon_wali_db',
            ])
            ->first();
    }

    private function canAccessPosyandu(mixed $userPosyanduId, mixed $targetPosyanduId): bool
    {
        return $userPosyanduId === null || (int) $userPosyanduId === (int) $targetPosyanduId;
    }

    /**
     * @return array{kode_tiket:string, inisial:string, umur_bulan:int, alasan:string}
     */
    private function buildQrPayload(object $rujukan): array
    {
        return [
            'kode_tiket' => $rujukan->kode_tiket,
            'inisial' => MockWhatsappService::inisialNama((string) $rujukan->nama_balita),
            'umur_bulan' => (int) $rujukan->umur_bulan,
            'alasan' => $rujukan->alasan,
        ];
    }

    /**
     * @param  array{kode_tiket:string, inisial:string, umur_bulan:int, alasan:string}  $payload
     */
    private function formatPesanRingkas(array $payload): string
    {
        return sprintf(
            "[CAKAP] Tiket Rujukan %s\nInisial: %s (%d bln)\nAlasan: %s\nSilakan tunjukkan kode ini kepada Bidan/Petugas Gizi.",
            $payload['kode_tiket'],
            $payload['inisial'],
            $payload['umur_bulan'],
            $payload['alasan']
        );
    }

    /**
     * @param  array{kode_tiket:string, inisial:string, umur_bulan:int, alasan:string}  $qrPayload
     */
    private function respondWithStatus(
        object $rujukan,
        array $qrPayload,
        string $statusKirim,
        string $dikirimPada,
        string $metaCode,
        string $metaMessage,
        ?string $pesanSimulasi
    ): JsonResponse {
        DB::table('rujukan')
            ->where('rujukan_id', $rujukan->rujukan_id)
            ->update([
                'status_kirim' => $statusKirim,
                'dikirim_pada' => $dikirimPada,
            ]);

        return ApiResponse::success(
            [
                'rujukan_id' => $rujukan->rujukan_id,
                'kode_tiket' => $rujukan->kode_tiket,
                'status_kirim' => $statusKirim,
                'dikirim_pada' => $dikirimPada,
                'qr_payload' => $qrPayload,
                'pesan_simulasi' => $pesanSimulasi,
            ],
            $metaCode,
            $metaMessage
        );
    }
}
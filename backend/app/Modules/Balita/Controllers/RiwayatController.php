<?php

declare(strict_types=1);

namespace App\Modules\Balita\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class RiwayatController extends Controller
{
    public function __invoke(Request $request, string $id): JsonResponse
    {
        $balita = DB::table('balita')
            ->where('balita_id', $id)
            ->first([
                'balita_id',
                'nama',
                'tanggal_lahir',
                'jenis_kelamin',
                'posyandu_id',
                'punya_kms',
            ]);

        if (! $balita) {
            return ApiResponse::error(
                'RESOURCE_NOT_FOUND',
                'Data balita tidak ditemukan.',
                404,
            );
        }

        $user = $request->user();
        if (
            $user !== null
            && isset($user->posyandu_id)
            && $user->posyandu_id !== null
            && (int) $user->posyandu_id !== (int) $balita->posyandu_id
        ) {
            return ApiResponse::error(
                'FORBIDDEN_ACCESS',
                'Anda tidak memiliki akses ke riwayat balita posyandu lain.',
                403,
            );
        }

        $riwayat = DB::table('penimbangan as p')
            ->leftJoin('status_gizi as sg', 'sg.penimbangan_id', '=', 'p.penimbangan_id')
            ->where('p.balita_id', $balita->balita_id)
            ->orderByDesc('p.tanggal_timbang')
            ->orderByDesc('p.dibuat_pada')
            ->get([
                'p.penimbangan_id',
                'p.tanggal_timbang',
                'p.umur_bulan',
                'p.berat_kg',
                'p.tinggi_cm',
                'p.posisi_ukur',
                'sg.z_bbu',
                'sg.z_tbu',
                'sg.z_bbtb',
                'sg.kategori_bbu',
                'sg.kategori_tbu',
                'sg.kategori_bbtb',
                'sg.naik_tidak',
                'sg.dua_t',
                'sg.bgm',
                'sg.perlu_rujukan',
                'sg.alasan_rujukan',
            ])
            ->map(static function (object $row): array {
                $statusNt = strtoupper(trim((string) ($row->naik_tidak ?? '')));
                if (! in_array($statusNt, ['N', 'T', 'BELUM'], true)) {
                    $statusNt = 'BELUM';
                }

                return [
                    'penimbangan_id' => $row->penimbangan_id,
                    'tanggal_timbang' => (string) $row->tanggal_timbang,
                    'umur_bulan' => (int) $row->umur_bulan,
                    'berat_kg' => (float) $row->berat_kg,
                    'tinggi_cm' => (float) $row->tinggi_cm,
                    'posisi_ukur' => $row->posisi_ukur,
                    'z_bbu' => $row->z_bbu !== null ? (float) $row->z_bbu : null,
                    'z_tbu' => $row->z_tbu !== null ? (float) $row->z_tbu : null,
                    'z_bbtb' => $row->z_bbtb !== null ? (float) $row->z_bbtb : null,
                    'kategori_bbu' => $row->kategori_bbu,
                    'kategori_tbu' => $row->kategori_tbu,
                    'kategori_bbtb' => $row->kategori_bbtb,
                    'naik_tidak' => $statusNt,
                    'dua_t' => (bool) ($row->dua_t ?? false),
                    'bgm' => (bool) ($row->bgm ?? false),
                    'perlu_rujukan' => (bool) ($row->perlu_rujukan ?? false),
                    'alasan_rujukan' => $row->alasan_rujukan,
                ];
            })
            ->values();

        $kurvaBbu = DB::table('standar_antropometri')
            ->where('indeks', 'BB_U')
            ->where('jenis_kelamin', strtoupper((string) $balita->jenis_kelamin))
            ->orderBy('nilai_acuan')
            ->get([
                'nilai_acuan',
                'sd_plus1',
                'median',
                'sd_min2',
                'sd_min3',
            ])
            ->map(static fn (object $row): array => [
                'umur_bulan' => (float) $row->nilai_acuan,
                'sd_plus1' => $row->sd_plus1 !== null ? (float) $row->sd_plus1 : null,
                'median' => $row->median !== null ? (float) $row->median : null,
                'sd_min2' => $row->sd_min2 !== null ? (float) $row->sd_min2 : null,
                'sd_min3' => $row->sd_min3 !== null ? (float) $row->sd_min3 : null,
            ])
            ->values();

        return ApiResponse::success(
            data: [
                'balita' => [
                    'balita_id' => $balita->balita_id,
                    'nama' => $balita->nama,
                    'tanggal_lahir' => (string) $balita->tanggal_lahir,
                    'jenis_kelamin' => strtoupper((string) $balita->jenis_kelamin),
                    'posyandu_id' => (int) $balita->posyandu_id,
                    'punya_kms' => (bool) $balita->punya_kms,
                ],
                'riwayat' => $riwayat,
                'kurva_bbu' => $kurvaBbu,
            ],
            code: 'BALITA_HISTORY_LOADED',
            message: 'Riwayat penimbangan dan kurva KMS berhasil dimuat.',
        );
    }
}
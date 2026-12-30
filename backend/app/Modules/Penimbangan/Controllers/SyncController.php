<?php

namespace App\Modules\Penimbangan\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SyncController extends Controller
{
    /**
     * Mengambil data awal posyandu milik kader dan seluruh tabel standar antropometri
     * Permenkes No. 2/2020 untuk disimpan ke IndexedDB (mode luring).
     * Mematuhi UU PDP: 0 NIK dan 0 hash OTP dikirim ke klien.
     */
    public function pull(Request $request): JsonResponse
    {
        $user = $request->user();
        $posyanduId = $user?->posyandu_id;

        if ($posyanduId === null) {
            return ApiResponse::error(
                'FORBIDDEN_ACCESS',
                'Akses ditolak: akun kader belum ditugaskan pada posyandu.',
                403
            );
        }

        $posyandu = DB::table('posyandu')
            ->select('posyandu_id', 'nama', 'desa', 'rw')
            ->where('posyandu_id', $posyanduId)
            ->first();

        $balita = DB::table('balita')
            ->select(
                'balita_id',
                'nama',
                'tanggal_lahir',
                'jenis_kelamin',
                'posyandu_id',
                'wali_id',
                'punya_kms',
                'dibuat_pada'
            )
            ->where('posyandu_id', $posyanduId)
            ->orderBy('nama')
            ->get();

        $waliIds = $balita->pluck('wali_id')->unique()->values()->all();
        $balitaIds = $balita->pluck('balita_id')->unique()->values()->all();

        $wali = $waliIds === []
            ? collect()
            : DB::table('wali')
                ->select('wali_id', 'nama', 'telepon', 'hubungan')
                ->whereIn('wali_id', $waliIds)
                ->orderBy('nama')
                ->get();

        $persetujuanWali = $balitaIds === []
            ? collect()
            : DB::table('persetujuan_wali')
                ->select(
                    'persetujuan_id',
                    'balita_id',
                    'wali_id',
                    'versi_teks',
                    'disetujui_pada',
                    'dicatat_oleh'
                )
                ->whereIn('balita_id', $balitaIds)
                ->get();

        $penimbangan = $balitaIds === []
            ? collect()
            : DB::table('penimbangan')
                ->select(
                    'penimbangan_id',
                    'balita_id',
                    'tanggal_timbang',
                    'berat_kg',
                    'tinggi_cm',
                    'posisi_ukur',
                    'umur_bulan',
                    'dicatat_oleh',
                    'dibuat_pada',
                    'diterima_server_pada'
                )
                ->whereIn('balita_id', $balitaIds)
                ->orderByDesc('tanggal_timbang')
                ->get();

        $penimbanganIds = $penimbangan->pluck('penimbangan_id')->unique()->values()->all();

        $statusGizi = $penimbanganIds === []
            ? collect()
            : DB::table('status_gizi')
                ->select(
                    'penimbangan_id',
                    'z_bbu',
                    'z_tbu',
                    'z_bbtb',
                    'kategori_bbu',
                    'kategori_tbu',
                    'kategori_bbtb',
                    'naik_tidak',
                    'dua_t',
                    'bgm',
                    'perlu_rujukan',
                    'alasan_rujukan',
                    'versi_standar'
                )
                ->whereIn('penimbangan_id', $penimbanganIds)
                ->get();

        $rujukan = $balitaIds === []
            ? collect()
            : DB::table('rujukan')
                ->select(
                    'rujukan_id',
                    'kode_tiket',
                    'balita_id',
                    'penimbangan_id',
                    'alasan',
                    'status',
                    'status_kirim',
                    'dikirim_pada',
                    'diterbitkan_oleh',
                    'diterbitkan_pada',
                    'diterima_server_pada',
                    'diterima_pada',
                    'selesai_pada'
                )
                ->whereIn('balita_id', $balitaIds)
                ->orderByDesc('diterbitkan_pada')
                ->get();

        $standarAntropometri = DB::table('standar_antropometri')
            ->select(
                'standar_id',
                'indeks',
                'jenis_kelamin',
                'nilai_acuan',
                'sd_min3',
                'sd_min2',
                'sd_min1',
                'median',
                'sd_plus1',
                'sd_plus2',
                'sd_plus3',
                'kbm_gram',
                'versi'
            )
            ->orderBy('standar_id')
            ->get();

        $counts = [
            'wali' => $wali->count(),
            'balita' => $balita->count(),
            'persetujuan_wali' => $persetujuanWali->count(),
            'penimbangan' => $penimbangan->count(),
            'status_gizi' => $statusGizi->count(),
            'rujukan' => $rujukan->count(),
            'standar_antropometri' => $standarAntropometri->count(),
        ];

        return ApiResponse::success(
            [
                'posyandu' => $posyandu,
                'synced_at' => now()->toIso8601String(),
                'wali' => $wali,
                'balita' => $balita,
                'persetujuan_wali' => $persetujuanWali,
                'penimbangan' => $penimbangan,
                'status_gizi' => $statusGizi,
                'rujukan' => $rujukan,
                'standar_antropometri' => $standarAntropometri,
            ],
            'SYNC_PULL_SUCCESS',
            'Data posyandu dan standar antropometri berhasil disinkronkan.',
            200,
            ['counts' => $counts]
        );
    }
}

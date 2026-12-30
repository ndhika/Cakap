<?php

namespace App\Modules\Audit\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AuditController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'jenis_aksi' => ['nullable', 'string', 'max:60'],
            'dari' => ['nullable', 'date_format:Y-m-d'],
            'sampai' => ['nullable', 'date_format:Y-m-d'],
            'tanggal_mulai' => ['nullable', 'date_format:Y-m-d'],
            'tanggal_selesai' => ['nullable', 'date_format:Y-m-d'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $perPage = (int) ($validated['per_page'] ?? 25);
        $dari = $validated['dari'] ?? $validated['tanggal_mulai'] ?? null;
        $sampai = $validated['sampai'] ?? $validated['tanggal_selesai'] ?? null;

        $query = DB::table('jejak_audit as a')
            ->leftJoin('pengguna as p', 'p.pengguna_id', '=', 'a.pengguna_id')
            ->select([
                'a.audit_id',
                'a.pengguna_id',
                'p.username as aktor_username',
                'p.nama as aktor_nama',
                'p.peran as aktor_peran',
                'a.jenis_aksi',
                'a.jenis_objek',
                'a.objek_id',
                'a.detail',
                'a.waktu',
            ]);

        if (! empty($validated['jenis_aksi'])) {
            $query->where('a.jenis_aksi', $validated['jenis_aksi']);
        }

        if ($dari !== null) {
            $query->where('a.waktu', '>=', "{$dari}T00:00:00");
        }

        if ($sampai !== null) {
            $query->where('a.waktu', '<=', "{$sampai}T23:59:59Z");
        }

        $paginator = $query
            ->orderByDesc('a.waktu')
            ->orderByDesc('a.audit_id')
            ->paginate($perPage);

        $items = collect($paginator->items())->map(static fn (object $row): array => [
            'audit_id' => $row->audit_id,
            'pengguna_id' => (int) $row->pengguna_id,
            'aktor_username' => $row->aktor_username,
            'aktor_nama' => $row->aktor_nama,
            'aktor_peran' => $row->aktor_peran,
            'jenis_aksi' => $row->jenis_aksi,
            'jenis_objek' => $row->jenis_objek,
            'objek_id' => $row->objek_id,
            'detail' => $row->detail,
            'waktu' => $row->waktu,
        ])->values()->all();

        return ApiResponse::success(
            $items,
            'AUDIT_LOGS_LOADED',
            'Daftar jejak audit berhasil dimuat.',
            200,
            [
                'pagination' => [
                    'current_page' => $paginator->currentPage(),
                    'per_page' => $paginator->perPage(),
                    'total' => $paginator->total(),
                    'last_page' => $paginator->lastPage(),
                ],
            ]
        );
    }
}

<?php

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Audit\Services\AuditLogger;
use App\Modules\Auth\Models\Pengguna;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class KaderController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $bidan = $request->user();

        $posyanduRows = DB::table('posyandu')
            ->where('bidan_pembina_id', $bidan->pengguna_id)
            ->orderBy('posyandu_id')
            ->get(['posyandu_id', 'nama', 'desa', 'rw']);

        $posyanduIds = $posyanduRows->pluck('posyandu_id')->all();

        $kaderRows = $posyanduIds === []
            ? collect()
            : DB::table('pengguna as p')
                ->join('posyandu as pos', 'pos.posyandu_id', '=', 'p.posyandu_id')
                ->leftJoinSub(
                    DB::table('personal_access_tokens')
                        ->where('tokenable_type', Pengguna::class)
                        ->selectRaw('tokenable_id, MAX(COALESCE(last_used_at, created_at)) as terakhir_masuk')
                        ->groupBy('tokenable_id'),
                    'pat',
                    'pat.tokenable_id',
                    '=',
                    'p.pengguna_id'
                )
                ->where('p.peran', 'kader')
                ->whereIn('p.posyandu_id', $posyanduIds)
                ->orderByDesc('p.aktif')
                ->orderBy('p.nama')
                ->get([
                    'p.pengguna_id',
                    'p.username',
                    'p.nama',
                    'p.peran',
                    'p.posyandu_id',
                    'pos.nama as posyandu_nama',
                    'p.aktif',
                    'pat.terakhir_masuk',
                ]);

        return ApiResponse::success(
            [
                'kader' => $kaderRows->map(static fn (object $row): array => [
                    'pengguna_id' => (int) $row->pengguna_id,
                    'username' => $row->username,
                    'nama' => $row->nama,
                    'peran' => $row->peran,
                    'posyandu_id' => (int) $row->posyandu_id,
                    'posyandu_nama' => $row->posyandu_nama,
                    'aktif' => (bool) $row->aktif,
                    'terakhir_masuk' => $row->terakhir_masuk,
                ])->values()->all(),
                'posyandu' => $posyanduRows->map(static fn (object $pos): array => [
                    'posyandu_id' => (int) $pos->posyandu_id,
                    'nama' => $pos->nama,
                    'desa' => $pos->desa,
                    'rw' => $pos->rw,
                ])->values()->all(),
            ],
            'KADER_LIST_LOADED',
            'Daftar akun kader posyandu binaan berhasil dimuat.',
            200
        );
    }

    public function store(Request $request): JsonResponse
    {
        $bidan = $request->user();

        $validated = $request->validate([
            'username' => ['required', 'string', 'min:3', 'max:40', 'regex:/^[a-zA-Z0-9._-]+$/', 'unique:pengguna,username'],
            'nama' => ['required', 'string', 'min:1', 'max:80'],
            'password' => ['required', 'string', 'min:8', 'max:128'],
            'posyandu_id' => ['required', 'integer'],
        ]);

        $posyandu = DB::table('posyandu')
            ->where('posyandu_id', $validated['posyandu_id'])
            ->where('bidan_pembina_id', $bidan->pengguna_id)
            ->first(['posyandu_id', 'nama']);

        if (! $posyandu) {
            return ApiResponse::error(
                'FORBIDDEN_ACCESS',
                'Posyandu tujuan bukan merupakan posyandu binaan Anda.',
                403
            );
        }

        $kader = DB::transaction(static function () use ($validated, $bidan, $posyandu): Pengguna {
            $created = Pengguna::create([
                'username' => trim($validated['username']),
                'password_hash' => Hash::make($validated['password']),
                'nama' => trim($validated['nama']),
                'peran' => 'kader',
                'posyandu_id' => (int) $posyandu->posyandu_id,
                'aktif' => true,
            ]);

            AuditLogger::record(
                (int) $bidan->pengguna_id,
                'kelola_akun',
                'Pengguna',
                (string) $created->pengguna_id,
                "Membuat akun kader {$created->username} untuk {$posyandu->nama}."
            );

            return $created;
        });

        return ApiResponse::success(
            [
                'pengguna_id' => (int) $kader->pengguna_id,
                'username' => $kader->username,
                'nama' => $kader->nama,
                'peran' => $kader->peran,
                'posyandu_id' => (int) $kader->posyandu_id,
                'posyandu_nama' => $posyandu->nama,
                'aktif' => (bool) $kader->aktif,
            ],
            'KADER_CREATED',
            'Akun kader baru berhasil dibuat.',
            201
        );
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $bidan = $request->user();

        $kader = Pengguna::where('pengguna_id', $id)
            ->where('peran', 'kader')
            ->first();

        if (! $kader) {
            return ApiResponse::error(
                'RESOURCE_NOT_FOUND',
                'Akun kader tidak ditemukan.',
                404
            );
        }

        $currentPosyandu = DB::table('posyandu')
            ->where('posyandu_id', $kader->posyandu_id)
            ->where('bidan_pembina_id', $bidan->pengguna_id)
            ->first(['posyandu_id', 'nama']);

        if (! $currentPosyandu) {
            return ApiResponse::error(
                'FORBIDDEN_ACCESS',
                'Akses ditolak: akun kader tersebut bukan berada di posyandu binaan Anda.',
                403
            );
        }

        $validated = $request->validate([
            'nama' => ['sometimes', 'required', 'string', 'min:1', 'max:80'],
            'posyandu_id' => ['sometimes', 'required', 'integer'],
            'aktif' => ['sometimes', 'required', 'boolean'],
            'password' => ['sometimes', 'nullable', 'string', 'min:8', 'max:128'],
        ]);

        $targetPosyandu = $currentPosyandu;
        if (array_key_exists('posyandu_id', $validated)) {
            $targetPosyandu = DB::table('posyandu')
                ->where('posyandu_id', $validated['posyandu_id'])
                ->where('bidan_pembina_id', $bidan->pengguna_id)
                ->first(['posyandu_id', 'nama']);

            if (! $targetPosyandu) {
                return ApiResponse::error(
                    'FORBIDDEN_ACCESS',
                    'Posyandu tujuan bukan merupakan posyandu binaan Anda.',
                    403
                );
            }
        }

        $changes = [];

        DB::transaction(static function () use ($kader, $validated, $bidan, $currentPosyandu, $targetPosyandu, &$changes): void {
            if (array_key_exists('nama', $validated)) {
                $newName = trim($validated['nama']);
                if ($newName !== $kader->nama) {
                    $kader->nama = $newName;
                    $changes[] = 'memperbarui nama';
                }
            }

            if (array_key_exists('posyandu_id', $validated) && (int) $validated['posyandu_id'] !== (int) $kader->posyandu_id) {
                $kader->posyandu_id = (int) $targetPosyandu->posyandu_id;
                $changes[] = "memindah posyandu dari {$currentPosyandu->nama} ke {$targetPosyandu->nama}";
            }

            $deactivated = false;
            if (array_key_exists('aktif', $validated)) {
                $newAktif = (bool) $validated['aktif'];
                if ($newAktif !== (bool) $kader->aktif) {
                    $kader->aktif = $newAktif;
                    $changes[] = $newAktif ? 'mengaktifkan akun' : 'menonaktifkan akun dan mencabut sesi aktif';
                }
                if (! $newAktif) {
                    $deactivated = true;
                }
            }

            if (! empty($validated['password'])) {
                $kader->password_hash = Hash::make($validated['password']);
                $changes[] = 'mengatur ulang kata sandi';
            }

            $kader->save();

            if ($deactivated) {
                $kader->tokens()->delete();
            }

            $summary = $changes === []
                ? "Memperbarui akun kader {$kader->username} tanpa perubahan atribut."
                : "Memperbarui akun kader {$kader->username}: " . implode(', ', $changes) . '.';

            AuditLogger::record(
                (int) $bidan->pengguna_id,
                'kelola_akun',
                'Pengguna',
                (string) $kader->pengguna_id,
                $summary
            );
        });

        return ApiResponse::success(
            [
                'pengguna_id' => (int) $kader->pengguna_id,
                'username' => $kader->username,
                'nama' => $kader->nama,
                'peran' => $kader->peran,
                'posyandu_id' => (int) $kader->posyandu_id,
                'posyandu_nama' => $targetPosyandu->nama,
                'aktif' => (bool) $kader->aktif,
            ],
            'KADER_UPDATED',
            'Data akun kader berhasil diperbarui.',
            200
        );
    }
}

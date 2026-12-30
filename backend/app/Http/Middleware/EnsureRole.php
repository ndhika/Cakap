<?php

namespace App\Http\Middleware;

use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;

class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if (! $user) {
            return ApiResponse::error(
                'UNAUTHENTICATED',
                'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.',
                401
            );
        }

        if (! $user->aktif) {
            $user->tokens()->delete();
            Log::warning('Inactive user access attempt; tokens revoked', [
                'pengguna_id' => $user->pengguna_id,
                'ip' => $request->ip(),
            ]);

            return ApiResponse::error(
                'UNAUTHENTICATED',
                'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.',
                401
            );
        }

        if (
            ($roles !== [] && ! in_array($user->peran, $roles, true))
            || ($user->peran === 'kader' && $user->posyandu_id === null)
        ) {
            return ApiResponse::error(
                'FORBIDDEN_ACCESS',
                'Akses ditolak: peran atau wilayah posyandu Anda tidak memiliki izin untuk tindakan ini.',
                403
            );
        }

        return $next($request);
    }
}

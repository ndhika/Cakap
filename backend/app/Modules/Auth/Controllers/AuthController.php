<?php

namespace App\Modules\Auth\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Auth\Models\Pengguna;
use App\Modules\Auth\Requests\LoginRequest;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    private const MAX_LOGIN_ATTEMPTS = 5;

    private const LOCKOUT_SECONDS = 900;

    public function login(LoginRequest $request): JsonResponse
    {
        $throttleKey = $request->throttleKey();

        if (RateLimiter::tooManyAttempts($throttleKey, self::MAX_LOGIN_ATTEMPTS)) {
            return ApiResponse::error(
                'LOGIN_RATE_LIMITED',
                'Terlalu banyak percobaan masuk gagal. Silakan coba kembali dalam 15 menit.',
                429
            );
        }

        $validated = $request->validated();
        $user = Pengguna::where('username', $validated['username'])->first();

        if (! $user || ! Hash::check($validated['password'], $user->password_hash) || ! $user->aktif) {
            RateLimiter::hit($throttleKey, self::LOCKOUT_SECONDS);
            $attempts = RateLimiter::attempts($throttleKey);

            $isInactive = $user !== null && ! $user->aktif;
            if ($isInactive) {
                $user->tokens()->delete();
            }

            Log::warning('Percobaan login ditolak.', [
                'username' => $validated['username'],
                'ip' => $request->ip(),
                'reason' => $isInactive ? 'inactive_account' : 'invalid_credentials',
                'attempts' => $attempts,
            ]);

            if ($user !== null && ($isInactive || $attempts >= self::MAX_LOGIN_ATTEMPTS)) {
                DB::table('jejak_audit')->insert([
                    'audit_id' => (string) Str::uuid(),
                    'pengguna_id' => $user->pengguna_id,
                    'jenis_aksi' => $isInactive ? 'login_akun_nonaktif' : 'login_gagal_beruntun',
                    'jenis_objek' => 'Pengguna',
                    'objek_id' => (string) $user->pengguna_id,
                    'detail' => $isInactive
                        ? 'Login ditolak karena akun nonaktif dan token aktif dicabut.'
                        : "Login gagal mencapai {$attempts} percobaan beruntun dari IP {$request->ip()}.",
                    'waktu' => now()->toIso8601String(),
                ]);
            }

            return ApiResponse::error(
                'INVALID_CREDENTIALS',
                'Username atau kata sandi salah, atau akun Anda sedang dinonaktifkan.',
                401
            );
        }

        RateLimiter::clear($throttleKey);

        $configuredExpiration = (int) config('sanctum.expiration', 720);
        $expiresInMinutes = $configuredExpiration > 0 ? $configuredExpiration : 720;
        $token = $user->createToken('cakap-api', ['*'], now()->addMinutes($expiresInMinutes))->plainTextToken;

        return ApiResponse::success(
            [
                'token' => $token,
                'token_type' => 'Bearer',
                'expires_in_minutes' => $expiresInMinutes,
                'user' => [
                    'pengguna_id' => $user->pengguna_id,
                    'username' => $user->username,
                    'nama' => $user->nama,
                    'peran' => $user->peran,
                    'posyandu_id' => $user->posyandu_id,
                ],
            ],
            'AUTH_LOGIN_SUCCESS',
            'Berhasil masuk ke sistem CAKAP.',
            200
        );
    }

    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $user || ! $user->aktif) {
            if ($user !== null) {
                $user->tokens()->delete();
            }

            return ApiResponse::error(
                'UNAUTHENTICATED',
                'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.',
                401
            );
        }

        $token = $user->currentAccessToken();
        if ($token !== null && method_exists($token, 'delete')) {
            $token->delete();
        }

        return ApiResponse::success(
            null,
            'AUTH_LOGOUT_SUCCESS',
            'Sesi Anda berhasil diakhiri.',
            200
        );
    }
}

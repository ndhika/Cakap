<?php

namespace App\Support;

use Illuminate\Http\JsonResponse;

/**
 * Pembungkus respons JSON standar untuk seluruh endpoint API CAKAP.
 * Baik respons sukses (2xx) maupun galat (4xx/5xx) wajib melewati kelas ini
 * agar struktur { meta, data, errors } selalu konsisten.
 */
class ApiResponse
{
    public static function success(
        mixed $data = null,
        string $code = 'SUCCESS',
        string $message = 'Permintaan berhasil diproses.',
        int $httpStatus = 200,
        array $extraMeta = []
    ): JsonResponse {
        return response()->json([
            'meta' => array_merge([
                'success' => true,
                'http_status' => $httpStatus,
                'code' => $code,
                'message' => $message,
                'timestamp' => now()->toIso8601String(),
            ], $extraMeta),
            'data' => $data,
            'errors' => null,
        ], $httpStatus);
    }

    public static function error(
        string $code,
        string $message,
        int $httpStatus = 400,
        ?array $errors = null,
        array $extraMeta = []
    ): JsonResponse {
        return response()->json([
            'meta' => array_merge([
                'success' => false,
                'http_status' => $httpStatus,
                'code' => $code,
                'message' => $message,
                'timestamp' => now()->toIso8601String(),
            ], $extraMeta),
            'data' => null,
            'errors' => $errors,
        ], $httpStatus);
    }
}

<?php

use App\Support\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

$stubResponse = static fn (string $endpoint) => ApiResponse::error(
    'ENDPOINT_NOT_IMPLEMENTED',
    'Kerangka kontrak API tersedia; siap diimplementasikan pada backlog fitur.',
    501,
    null,
    ['endpoint' => $endpoint]
);

Route::get('/health', static function () {
    return ApiResponse::success(
        [
            'service' => 'cakap-api',
            'architecture' => 'modular-monolith',
        ],
        'HEALTH_OK',
        'Layanan API CAKAP beroperasi normal.'
    );
});

Route::post('/auth/login', static fn () => $stubResponse('POST /api/auth/login'));
Route::post('/ibu/otp/request', static fn () => $stubResponse('POST /api/ibu/otp/request'));
Route::post('/ibu/otp/verify', static fn () => $stubResponse('POST /api/ibu/otp/verify'));

Route::middleware('auth:sanctum')->group(static function () use ($stubResponse) {
    Route::post('/auth/logout', static fn () => $stubResponse('POST /api/auth/logout'));

    Route::get('/sync/pull', static fn () => $stubResponse('GET /api/sync/pull'));
    Route::post('/sync/push', static fn () => $stubResponse('POST /api/sync/push'));

    Route::get('/rujukan', static fn () => $stubResponse('GET /api/rujukan'));
    Route::post('/rujukan/{id}/share', static fn (Request $request, string $id) => $stubResponse("POST /api/rujukan/{$id}/share"));
    Route::patch('/rujukan/{id}/tindak-lanjut', static fn (Request $request, string $id) => $stubResponse("PATCH /api/rujukan/{$id}/tindak-lanjut"));

    Route::get('/balita/{id}/riwayat', static fn (Request $request, string $id) => $stubResponse("GET /api/balita/{$id}/riwayat"));
    Route::post('/skdn/export', static fn () => $stubResponse('POST /api/skdn/export'));

    Route::get('/kader', static fn () => $stubResponse('GET /api/kader'));
    Route::post('/kader', static fn () => $stubResponse('POST /api/kader'));
    Route::patch('/kader/{id}', static fn (Request $request, string $id) => $stubResponse("PATCH /api/kader/{$id}"));
    Route::get('/audit', static fn () => $stubResponse('GET /api/audit'));
});

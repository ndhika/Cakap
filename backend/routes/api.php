<?php

use App\Modules\Audit\Controllers\AuditController;
use App\Modules\Auth\Controllers\AuthController;
use App\Modules\Auth\Controllers\KaderController;
use App\Modules\Penimbangan\Controllers\SyncController;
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

Route::post('/auth/login', [AuthController::class, 'login']);
Route::post('/ibu/otp/request', static fn () => $stubResponse('POST /api/ibu/otp/request'));
Route::post('/ibu/otp/verify', static fn () => $stubResponse('POST /api/ibu/otp/verify'));

Route::middleware('auth:sanctum')->group(static function () use ($stubResponse) {
    Route::post('/auth/logout', [AuthController::class, 'logout'])->middleware('role:kader,bidan');

    Route::middleware('role:kader')->group(static function () use ($stubResponse) {
        Route::get('/sync/pull', [SyncController::class, 'pull']);
        Route::post('/sync/push', [SyncController::class, 'push']);
        Route::post('/rujukan/{id}/share', static fn (Request $request, string $id) => $stubResponse("POST /api/rujukan/{$id}/share"));
    });

    Route::middleware('role:bidan')->group(static function () use ($stubResponse) {
        Route::patch('/rujukan/{id}/tindak-lanjut', static fn (Request $request, string $id) => $stubResponse("PATCH /api/rujukan/{$id}/tindak-lanjut"));
        Route::get('/kader', [KaderController::class, 'index']);
        Route::post('/kader', [KaderController::class, 'store']);
        Route::patch('/kader/{id}', [KaderController::class, 'update'])->whereNumber('id');
        Route::get('/audit', [AuditController::class, 'index']);
    });

    Route::middleware('role:kader,bidan')->group(static function () use ($stubResponse) {
        Route::get('/rujukan', static fn () => $stubResponse('GET /api/rujukan'));
        Route::get('/balita/{id}/riwayat', static fn (Request $request, string $id) => $stubResponse("GET /api/balita/{$id}/riwayat"));
        Route::post('/skdn/export', static fn () => $stubResponse('POST /api/skdn/export'));
    });
});

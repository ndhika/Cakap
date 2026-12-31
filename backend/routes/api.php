<?php

use App\Modules\Balita\Controllers\RiwayatController;
use App\Modules\Audit\Controllers\AuditController;
use App\Modules\Auth\Controllers\AuthController;
use App\Modules\Auth\Controllers\IbuOtpController;
use App\Modules\Auth\Controllers\KaderController;
use App\Modules\Penimbangan\Controllers\SyncController;
use App\Modules\Rujukan\Controllers\RujukanController;
use App\Modules\Rujukan\Controllers\RujukanShareController;
use App\Modules\Skdn\Controllers\SkdnController;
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
Route::post('/ibu/otp/request', [IbuOtpController::class, 'requestOtp']);
Route::post('/ibu/otp/verify', [IbuOtpController::class, 'verifyOtp']);

Route::middleware('auth:sanctum')->group(static function () use ($stubResponse) {
    Route::post('/auth/logout', [AuthController::class, 'logout'])->middleware('role:kader,bidan');

    Route::middleware('role:kader')->group(static function () {
        Route::get('/sync/pull', [SyncController::class, 'pull']);
        Route::post('/sync/push', [SyncController::class, 'push']);
        Route::post('/rujukan/{id}/share', RujukanShareController::class);
    });

    Route::middleware('role:bidan')->group(static function () {
        Route::patch('/rujukan/{id}/tindak-lanjut', [RujukanController::class, 'tindakLanjut']);
        Route::get('/kader', [KaderController::class, 'index']);
        Route::post('/kader', [KaderController::class, 'store']);
        Route::patch('/kader/{id}', [KaderController::class, 'update'])->whereNumber('id');
        Route::get('/audit', [AuditController::class, 'index']);
    });

    Route::middleware('role:kader,bidan')->group(static function () {
        Route::get('/rujukan', [RujukanController::class, 'index']);
        Route::get('/balita/{id}/riwayat', RiwayatController::class);
        Route::get('/skdn', [SkdnController::class, 'index']);
        Route::post('/skdn/export', [SkdnController::class, 'export']);
    });
});
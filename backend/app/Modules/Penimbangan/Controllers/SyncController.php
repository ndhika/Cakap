<?php

namespace App\Modules\Penimbangan\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Penimbangan\Requests\SyncPushRequest;
use App\Modules\Penimbangan\Services\SyncService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SyncController extends Controller
{
    public function __construct(
        private readonly SyncService $syncService
    ) {}

    public function pull(Request $request): JsonResponse
    {
        $data = $this->syncService->pull($request->user());
        $counts = [
            'wali' => count($data['wali']),
            'balita' => count($data['balita']),
            'persetujuan_wali' => count($data['persetujuan_wali']),
            'penimbangan' => count($data['penimbangan']),
            'status_gizi' => count($data['status_gizi']),
            'rujukan' => count($data['rujukan']),
            'standar_antropometri' => count($data['standar_antropometri']),
        ];

        return ApiResponse::success(
            $data,
            'SYNC_PULL_SUCCESS',
            'Data posyandu dan tabel standar antropometri berhasil dimuat.',
            200,
            ['counts' => $counts]
        );
    }

    public function push(SyncPushRequest $request): JsonResponse
    {
        $result = $this->syncService->push($request->user(), $request->validated());

        return ApiResponse::success(
            $result,
            'SYNC_PUSH_COMPLETED',
            'Sinkronisasi data berhasil tanpa duplikasi.'
        );
    }
}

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

        return ApiResponse::success(
            $data,
            'SYNC_PULL_SUCCESS',
            'Data posyandu dan tabel standar antropometri berhasil dimuat.'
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

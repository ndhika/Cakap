<?php

declare(strict_types=1);

namespace App\Modules\Rujukan\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Rujukan\Requests\TindakLanjutRequest;
use App\Modules\Rujukan\Services\RujukanStateService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RujukanController extends Controller
{
    public function __construct(
        private readonly RujukanStateService $rujukanStateService
    ) {}

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['nullable', 'string', 'max:30'],
            'kode_tiket' => ['nullable', 'string', 'max:30'],
            'q' => ['nullable', 'string', 'max:30'],
            'tertunda_only' => ['nullable'],
            'is_tertunda' => ['nullable'],
        ]);

        $result = $this->rujukanStateService->listForUser($request->user(), $validated);

        return ApiResponse::success(
            $result['items'],
            'REFERRAL_LIST_LOADED',
            'Daftar tiket rujukan berhasil dimuat.',
            200,
            ['summary' => $result['summary']]
        );
    }

    public function tindakLanjut(TindakLanjutRequest $request, string $id): JsonResponse
    {
        $result = $this->rujukanStateService->applyFollowUp(
            $request->user(),
            $id,
            (string) $request->validated('status'),
            (string) $request->validated('catatan')
        );

        if (! $result['ok']) {
            return ApiResponse::error(
                $result['code'],
                $result['message'],
                $result['status_code']
            );
        }

        return ApiResponse::success(
            $result['data'],
            $result['code'],
            $result['message'],
            200
        );
    }
}

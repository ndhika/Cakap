<?php

declare(strict_types=1);

namespace App\Modules\Rujukan\Requests;

use App\Modules\Rujukan\Services\RujukanStateService;
use App\Support\ApiResponse;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Validation\Rule;

class TindakLanjutRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();
        if (! $user || $user->peran !== 'bidan') {
            return false;
        }

        $rujukanId = (string) $this->route('id');
        if ($rujukanId === '') {
            return true;
        }

        $row = app(RujukanStateService::class)->findScopedForBidanCheck($rujukanId);
        if (! $row) {
            // Biarkan controller membalas 404 RESOURCE_NOT_FOUND
            return true;
        }

        return $row->bidan_pembina_id !== null
            && (int) $row->bidan_pembina_id === (int) $user->pengguna_id;
    }

    protected function prepareForValidation(): void
    {
        $rawStatus = $this->input('status', $this->input('status_baru'));
        $rawCatatan = $this->input('catatan');

        $this->merge([
            'status' => is_string($rawStatus) ? strtolower(trim($rawStatus)) : $rawStatus,
            'catatan' => is_string($rawCatatan) ? trim($rawCatatan) : $rawCatatan,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'status' => ['required', 'string', Rule::in(['diterbitkan', 'diterima', 'ditindaklanjuti', 'selesai', 'dibatalkan'])],
            'catatan' => ['required', 'string', 'min:1', 'max:2000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'catatan.required' => 'Catatan tindak lanjut wajib diisi.',
            'catatan.min' => 'Catatan tindak lanjut wajib diisi.',
            'status.required' => 'Status rujukan baru wajib dipilih.',
            'status.in' => 'Status rujukan baru tidak dikenali.',
        ];
    }

    protected function failedValidation(Validator $validator): void
    {
        if ($validator->errors()->has('catatan')) {
            throw new HttpResponseException(
                ApiResponse::error(
                    'FOLLOWUP_NOTE_REQUIRED',
                    'Catatan tindak lanjut wajib diisi.',
                    422,
                    $validator->errors()->toArray()
                )
            );
        }

        throw new HttpResponseException(
            ApiResponse::error(
                'VALIDATION_ERROR',
                'Data tindak lanjut tidak valid.',
                422,
                $validator->errors()->toArray()
            )
        );
    }
}

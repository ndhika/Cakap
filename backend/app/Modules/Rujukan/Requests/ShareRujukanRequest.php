<?php

declare(strict_types=1);

namespace App\Modules\Rujukan\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ShareRujukanRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'metode' => ['nullable', 'string', 'in:wa,qr_luring'],
            'telepon_wali' => ['nullable', 'string', 'max:30'],
            'simulasi_gagal' => ['nullable', 'boolean'],
        ];
    }

    public function metode(): string
    {
        return (string) $this->validated('metode', 'wa');
    }

    public function simulasiGagal(): bool
    {
        return (bool) $this->validated('simulasi_gagal', false);
    }

    public function teleponWali(): ?string
    {
        $telepon = $this->validated('telepon_wali');

        return is_string($telepon) ? $telepon : null;
    }
}
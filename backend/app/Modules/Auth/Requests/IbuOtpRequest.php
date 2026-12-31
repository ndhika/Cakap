<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests;

use Illuminate\Foundation\Http\FormRequest;

class IbuOtpRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $telepon = $this->input('telepon');
        if (is_string($telepon)) {
            $digits = preg_replace('/\D+/', '', trim($telepon)) ?? '';
            if (str_starts_with($digits, '62')) {
                $digits = '0' . substr($digits, 2);
            }

            $this->merge([
                'telepon' => $digits,
            ]);
        }
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'telepon' => ['required', 'string', 'regex:/^[0-9]{8,15}$/'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'telepon.required' => 'Nomor telepon wali wajib diisi.',
            'telepon.regex' => 'Nomor telepon harus berupa 8 hingga 15 digit angka.',
        ];
    }
}

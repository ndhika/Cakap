<?php

declare(strict_types=1);

namespace App\Modules\Auth\Requests;

use Illuminate\Foundation\Http\FormRequest;

class IbuOtpVerifyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $merged = [];

        $telepon = $this->input('telepon');
        if (is_string($telepon)) {
            $digits = preg_replace('/\D+/', '', trim($telepon)) ?? '';
            if (str_starts_with($digits, '62')) {
                $digits = '0' . substr($digits, 2);
            }
            $merged['telepon'] = $digits;
        }

        $otp = $this->input('otp');
        if (is_string($otp)) {
            $merged['otp'] = trim($otp);
        }

        if ($merged !== []) {
            $this->merge($merged);
        }
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'telepon' => ['required', 'string', 'regex:/^[0-9]{8,15}$/'],
            'otp' => ['required', 'string', 'regex:/^\d{6}$/'],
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
            'otp.required' => 'Kode OTP wajib diisi.',
            'otp.regex' => 'Kode OTP harus terdiri dari 6 digit angka.',
        ];
    }
}

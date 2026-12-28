<?php

namespace App\Services;

use RuntimeException;

/**
 * Enkripsi NIK wali opsional menggunakan AES-256-GCM hanya di sisi server.
 * NIK tidak pernah dikirim ke klien atau dimasukkan ke log audit/QR/skrip ekspor.
 */
class NikCryptoService
{
    private const CIPHER = 'aes-256-gcm';

    public function encrypt(?string $nikPlain): ?string
    {
        if ($nikPlain === null || $nikPlain === '') {
            return null;
        }

        $key = $this->resolveKey();
        $iv = random_bytes(12);
        $tag = '';

        $ciphertext = openssl_encrypt($nikPlain, self::CIPHER, $key, OPENSSL_RAW_DATA, $iv, $tag);
        if ($ciphertext === false) {
            throw new RuntimeException('Gagal mengenkripsi NIK.');
        }

        return $iv . $tag . $ciphertext;
    }

    public function decrypt(?string $blob): ?string
    {
        if ($blob === null || strlen($blob) <= 28) {
            return null;
        }

        $key = $this->resolveKey();
        $iv = substr($blob, 0, 12);
        $tag = substr($blob, 12, 16);
        $ciphertext = substr($blob, 28);

        $plain = openssl_decrypt($ciphertext, self::CIPHER, $key, OPENSSL_RAW_DATA, $iv, $tag);

        return $plain === false ? null : $plain;
    }

    private function resolveKey(): string
    {
        $raw = (string) (env('NIK_ENCRYPTION_KEY') ?: config('app.key', ''));
        if ($raw === '') {
            throw new RuntimeException('NIK_ENCRYPTION_KEY belum dikonfigurasi.');
        }

        return hash('sha256', $raw, true);
    }
}

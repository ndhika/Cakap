<?php

declare(strict_types=1);

namespace App\Services;

use Illuminate\Support\Facades\Log;

/**
 * Layanan simulasi gateway WhatsApp untuk mencatat pengiriman OTP
 * dan distribusi tiket rujukan tanpa memanggil API eksternal.
 */
class MockWhatsappService
{
    private const MAX_INITIAL_LENGTH = 3;

    public static function inisialNama(string $nama): string
    {
        $words = array_filter(preg_split('/\s+/u', trim($nama)) ?: []);
        $picked = array_slice($words, 0, self::MAX_INITIAL_LENGTH);

        $initials = implode('', array_map(
            static fn (string $word): string => mb_strtoupper(mb_substr($word, 0, 1)),
            $picked
        ));

        return $initials !== '' ? $initials : 'AN';
    }

    /**
     * @return array{status_kirim: string, dikirim_pada: string}
     */
    public function kirimTiketRujukan(
        string $kodeTiket,
        ?string $teleponTujuan,
        string $pesanRingkas,
        bool $simulasiGagal = false
    ): array {
        $waktu = now()->toIso8601String();

        if ($teleponTujuan === null || trim($teleponTujuan) === '') {
            Log::info('[MockWA] Nomor wali kosong; fallback ke QR luring.', [
                'kode_tiket' => $kodeTiket,
            ]);

            return [
                'status_kirim' => 'qr_luring',
                'dikirim_pada' => $waktu,
            ];
        }

        if ($simulasiGagal) {
            Log::warning('[MockWA] Simulasi pengiriman tiket rujukan gagal.', [
                'kode_tiket' => $kodeTiket,
            ]);

            return [
                'status_kirim' => 'gagal',
                'dikirim_pada' => $waktu,
            ];
        }

        Log::info('[MockWA] Simulasi pengiriman tiket rujukan berhasil.', [
            'kode_tiket' => $kodeTiket,
            'pesan' => $pesanRingkas,
        ]);

        return [
            'status_kirim' => 'terkirim',
            'dikirim_pada' => $waktu,
        ];
    }

    public function kirimOtp(string $telepon, string $kodeOtp): void
    {
        Log::info('[MockWA] Simulasi pengiriman OTP portal ibu.', [
            'telepon_masked' => substr($telepon, 0, 4) . '****' . substr($telepon, -2),
            'otp_preview' => $kodeOtp,
        ]);
    }
}
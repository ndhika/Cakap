<?php

namespace App\Services;

use Illuminate\Support\Facades\Log;

/**
 * Layanan simulasi gateway WhatsApp untuk mencatat pengiriman OTP
 * dan distribusi tiket rujukan tanpa memanggil API eksternal.
 */
class MockWhatsappService
{
    /**
     * @return array{status_kirim: string, dikirim_pada: string}
     */
    public function kirimTiketRujukan(string $kodeTiket, ?string $teleponTujuan, string $pesanRingkas): array
    {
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

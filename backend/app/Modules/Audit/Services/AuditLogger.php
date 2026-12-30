<?php

namespace App\Modules\Audit\Services;

use App\Modules\Audit\Models\JejakAudit;
use Illuminate\Support\Str;

/**
 * Layanan pencatatan jejak audit terpusat (append-only, bebas NIK).
 */
class AuditLogger
{
    /**
     * Mencatat satu peristiwa penting ke tabel jejak_audit.
     */
    public static function record(
        int $penggunaId,
        string $jenisAksi,
        string $jenisObjek,
        string $objekId,
        ?string $detail = null,
        ?string $waktu = null
    ): JejakAudit {
        return JejakAudit::create([
            'audit_id' => (string) Str::uuid(),
            'pengguna_id' => $penggunaId,
            'jenis_aksi' => $jenisAksi,
            'jenis_objek' => $jenisObjek,
            'objek_id' => $objekId,
            'detail' => self::sanitizeDetail($detail),
            'waktu' => $waktu ?? now()->toIso8601String(),
        ]);
    }

    /**
     * Menghapus rangkaian 16 digit (potensi NIK) dari detail audit sebagai lapis pengaman UU PDP.
     */
    private static function sanitizeDetail(?string $detail): ?string
    {
        if ($detail === null) {
            return null;
        }

        return (string) preg_replace('/\b\d{16}\b/', '[DISENSOR]', $detail);
    }
}

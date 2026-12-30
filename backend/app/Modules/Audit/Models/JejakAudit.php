<?php

namespace App\Modules\Audit\Models;

use Illuminate\Database\Eloquent\Model;
use LogicException;

/**
 * Model append-only untuk tabel jejak_audit.
 * Seluruh upaya ubah atau hapus baris audit ditolak secara defensif.
 */
class JejakAudit extends Model
{
    protected $table = 'jejak_audit';

    protected $primaryKey = 'audit_id';

    public $incrementing = false;

    protected $keyType = 'string';

    public $timestamps = false;

    protected $fillable = [
        'audit_id',
        'pengguna_id',
        'jenis_aksi',
        'jenis_objek',
        'objek_id',
        'detail',
        'waktu',
    ];

    protected static function booted(): void
    {
        static::updating(static function (): never {
            throw new LogicException('Jejak audit bersifat append-only dan tidak dapat diubah.');
        });

        static::deleting(static function (): never {
            throw new LogicException('Jejak audit bersifat append-only dan tidak dapat dihapus.');
        });
    }

    public function update(array $attributes = [], array $options = []): bool
    {
        throw new LogicException('Jejak audit bersifat append-only dan tidak dapat diubah.');
    }

    public function delete(): ?bool
    {
        throw new LogicException('Jejak audit bersifat append-only dan tidak dapat dihapus.');
    }
}

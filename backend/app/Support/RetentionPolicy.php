<?php

namespace App\Support;

use InvalidArgumentException;

/**
 * Validator kebijakan retensi data pertumbuhan CAKAP (REQ-D06).
 * Rentang sah: 60..300 bulan (5 hingga 25 tahun) tanpa penghapusan otomatis.
 */
class RetentionPolicy
{
    public const MIN_MONTHS = 60;
    public const MAX_MONTHS = 300;

    public static function validateMonths(?int $months = null): int
    {
        $value = $months ?? (int) config('cakap.retention_months', self::MIN_MONTHS);

        if ($value < self::MIN_MONTHS || $value > self::MAX_MONTHS) {
            throw new InvalidArgumentException(
                sprintf(
                    'CAKAP_RETENTION_MONTHS harus berada di antara %d dan %d bulan (diterima: %d).',
                    self::MIN_MONTHS,
                    self::MAX_MONTHS,
                    $value
                )
            );
        }

        return $value;
    }
}

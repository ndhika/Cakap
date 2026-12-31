<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Kebijakan Retensi Data Pertumbuhan (REQ-D06, Permenkes 24/2022 Pasal 39)
    |--------------------------------------------------------------------------
    | Nilai sah berada pada rentang 60..300 bulan (5 hingga 25 tahun).
    | Sistem CAKAP tidak menyediakan cron/fitur penghapusan otomatis data
    | historis penimbangan balita.
    */
    'retention_months' => (int) env('CAKAP_RETENTION_MONTHS', 60),
    'retention_min_months' => 60,
    'retention_max_months' => 300,
    'auto_purge_enabled' => false,

    /*
    |--------------------------------------------------------------------------
    | Konfigurasi Backup Terenkripsi Harian (REQ-N09, RPO <= 24 jam)
    |--------------------------------------------------------------------------
    */
    'backup' => [
        'directory' => storage_path('app/backups'),
        'cipher' => 'aes-256-gcm',
        'rpo_hours' => 24,
        'encryption_key' => env('BACKUP_ENCRYPTION_KEY'),
    ],
];

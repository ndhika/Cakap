<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Jadwal backup terenkripsi harian (REQ-N09, RPO <= 24 jam). Tidak ada jadwal penghapusan data (REQ-D06).
Schedule::command('cakap:backup')->dailyAt('02:00');

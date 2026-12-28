<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class StandarAntropometriSeeder extends Seeder
{
    public function run(): void
    {
        $path = database_path('seeders/data/standar_antropometri_pmk_2_2020.json');
        $payload = json_decode((string) file_get_contents($path), true);

        if (! is_array($payload) || empty($payload['records'])) {
            throw new RuntimeException('Dataset standar antropometri Permenkes 2/2020 tidak valid.');
        }

        $versi = $payload['versi'] ?? 'PMK-2-2020';

        DB::transaction(function () use ($payload, $versi): void {
            foreach ($payload['records'] as $row) {
                DB::table('standar_antropometri')->updateOrInsert(
                    [
                        'indeks' => $row['indeks'],
                        'jenis_kelamin' => $row['jenis_kelamin'],
                        'nilai_acuan' => $row['nilai_acuan'],
                    ],
                    [
                        'sd_min3' => $row['sd_min3'],
                        'sd_min2' => $row['sd_min2'],
                        'sd_min1' => $row['sd_min1'],
                        'median' => $row['median'],
                        'sd_plus1' => $row['sd_plus1'],
                        'sd_plus2' => $row['sd_plus2'],
                        'sd_plus3' => $row['sd_plus3'],
                        'kbm_gram' => $row['kbm_gram'],
                        'versi' => $versi,
                    ]
                );
            }
        });
    }
}

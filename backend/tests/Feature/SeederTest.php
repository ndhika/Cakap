<?php

namespace Tests\Feature;

use App\Services\NikCryptoService;
use Carbon\CarbonImmutable;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_standar_antropometri_seeder_populates_all_six_indices_completely(): void
    {
        $this->seed(DatabaseSeeder::class);

        $expectedCounts = [
            'BB_U' => 122,  // 0..60 bln x 2 jenis kelamin
            'PB_U' => 48,   // 0..23 bln x 2 jenis kelamin
            'TB_U' => 74,   // 24..60 bln x 2 jenis kelamin
            'BB_PB' => 262, // 45.0..110.0 cm step 0.5 x 2 jenis kelamin
            'BB_TB' => 222, // 65.0..120.0 cm step 0.5 x 2 jenis kelamin
            'KBM' => 120,   // 1..60 bln x 2 jenis kelamin
        ];

        $total = 0;
        foreach ($expectedCounts as $indeks => $count) {
            $actual = DB::table('standar_antropometri')->where('indeks', $indeks)->count();
            $this->assertSame($count, $actual, "Jumlah baris indeks {$indeks} tidak sesuai.");
            $total += $actual;
        }

        $this->assertGreaterThanOrEqual(400, $total);
        $this->assertSame(800, (int) DB::table('standar_antropometri')->where(['indeks' => 'KBM', 'jenis_kelamin' => 'L', 'nilai_acuan' => 1])->value('kbm_gram'));
        $this->assertSame(900, (int) DB::table('standar_antropometri')->where(['indeks' => 'KBM', 'jenis_kelamin' => 'P', 'nilai_acuan' => 2])->value('kbm_gram'));
        $this->assertSame(200, (int) DB::table('standar_antropometri')->where(['indeks' => 'KBM', 'jenis_kelamin' => 'L', 'nilai_acuan' => 12])->value('kbm_gram'));
    }

    public function test_demo_seed_meets_minimum_counts_scenarios_security_and_idempotency(): void
    {
        $this->seed(DatabaseSeeder::class);

        $this->assertGreaterThanOrEqual(2, DB::table('posyandu')->count());
        $this->assertGreaterThanOrEqual(3, DB::table('pengguna')->count());
        $this->assertGreaterThanOrEqual(15, DB::table('wali')->count());
        $this->assertGreaterThanOrEqual(20, DB::table('balita')->count());
        $this->assertGreaterThanOrEqual(30, DB::table('penimbangan')->count());
        $this->assertGreaterThanOrEqual(4, DB::table('rujukan')->count());

        // Verifikasi akun demo dan isolasi posyandu
        $bidan = DB::table('pengguna')->where('username', 'bidan01')->first();
        $kader1 = DB::table('pengguna')->where('username', 'kader01')->first();
        $kader2 = DB::table('pengguna')->where('username', 'kader02')->first();

        $this->assertNotNull($bidan);
        $this->assertSame('bidan', $bidan->peran);
        $this->assertTrue(Hash::check('Password123!', $bidan->password_hash));
        $this->assertSame(1, (int) $kader1->posyandu_id);
        $this->assertSame(2, (int) $kader2->posyandu_id);

        // Verifikasi skenario klinis & rujukan (N, T, BELUM, 2T, BGM, Wasting, Turun Ekstrem, TERTUNDA > 7 hari)
        $this->assertGreaterThanOrEqual(1, DB::table('status_gizi')->where('naik_tidak', 'N')->count());
        $this->assertGreaterThanOrEqual(1, DB::table('status_gizi')->where('naik_tidak', 'T')->count());
        $this->assertGreaterThanOrEqual(1, DB::table('status_gizi')->where('naik_tidak', 'BELUM')->count());
        $this->assertGreaterThanOrEqual(1, DB::table('status_gizi')->where('dua_t', 1)->count());
        $this->assertGreaterThanOrEqual(1, DB::table('status_gizi')->where('bgm', 1)->where('z_bbu', '<', -3)->count());
        $this->assertGreaterThanOrEqual(1, DB::table('status_gizi')->where('z_bbtb', '<', -2)->count());
        $this->assertGreaterThanOrEqual(1, DB::table('status_gizi')->where('alasan_rujukan', 'like', '%Turun Ekstrem%')->count());

        $tertundaCount = DB::table('rujukan')
            ->where('status', 'diterbitkan')
            ->get()
            ->filter(fn ($r) => CarbonImmutable::parse($r->diterbitkan_pada)->lt(CarbonImmutable::now()->subDays(7)))
            ->count();
        $this->assertGreaterThanOrEqual(2, $tertundaCount);

        // Verifikasi NIK terenkripsi tidak terbaca polos & bisa didekripsi server
        $waliWithNik = DB::table('wali')->whereNotNull('nik_terenkripsi')->first();
        $this->assertNotNull($waliWithNik);
        $this->assertStringNotContainsString('3374000000000001', (string) $waliWithNik->nik_terenkripsi);
        $this->assertSame('3374000000000001', app(NikCryptoService::class)->decrypt($waliWithNik->nik_terenkripsi));

        // Idempotensi: jalankan ulang seeder tidak menggandakan data
        $balitaBefore = DB::table('balita')->count();
        $standarBefore = DB::table('standar_antropometri')->count();
        $this->seed(DatabaseSeeder::class);

        $this->assertSame($balitaBefore, DB::table('balita')->count());
        $this->assertSame($standarBefore, DB::table('standar_antropometri')->count());
    }
}

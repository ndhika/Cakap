<?php

namespace Tests\Feature;

use App\Console\Commands\BackupEncryptedDatabase;
use App\Modules\Auth\Models\Pengguna;
use App\Support\RetentionPolicy;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class SecurityIdorSuiteTest extends TestCase
{
    use RefreshDatabase;

    private string $kader1Token;

    private string $bidan1Token;

    private string $bidan2Token;

    private string $ibuToken;

    private int $kader1Id;

    private int $kader2Id;

    private string $balitaPos2Id = '550e8400-e29b-41d4-a716-000000000204';

    private string $rujukanPos1Id = '550e8400-e29b-41d4-a716-000000000401';

    private string $rujukanPos2Id = '550e8400-e29b-41d4-a716-000000000404';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);

        $kader1 = Pengguna::where('username', 'kader01')->firstOrFail();
        $kader2 = Pengguna::where('username', 'kader02')->firstOrFail();
        $bidan1 = Pengguna::where('username', 'bidan01')->firstOrFail();

        $this->kader1Id = (int) $kader1->pengguna_id;
        $this->kader2Id = (int) $kader2->pengguna_id;

        $bidan2 = Pengguna::create([
            'username' => 'bidan_luar02',
            'password_hash' => Hash::make('Password123!'),
            'nama' => 'Bidan Wilayah Lain',
            'peran' => 'bidan',
            'posyandu_id' => null,
            'aktif' => true,
        ]);

        $ibu = Pengguna::create([
            'username' => 'ibu_idor_test',
            'password_hash' => Hash::make('Password123!'),
            'nama' => 'Ibu Uji IDOR',
            'peran' => 'ibu',
            'posyandu_id' => null,
            'aktif' => true,
        ]);

        $this->kader1Token = $kader1->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;
        $this->bidan1Token = $bidan1->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;
        $this->bidan2Token = $bidan2->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;
        $this->ibuToken = $ibu->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;
    }

    /**
     * >= 10 skenario lintas peran & lintas wilayah posyandu (REQ-N07) seluruhnya harus 403 / 401.
     *
     * @return array<string, array{0: string, 1: string, 2: string, 3: array<string, mixed>, 4: int, 5: string}>
     */
    public static function crossPrivilegeCases(): array
    {
        return [
            '01 kader1 baca riwayat balita posyandu2' => [
                'kader1', 'GET', '/api/balita/{balitaPos2}/riwayat', [], 403, 'FORBIDDEN_ACCESS',
            ],
            '02 kader1 sync push lintas posyandu2' => [
                'kader1', 'POST', '/api/sync/push', [
                    'balita' => [[
                        'balita_id' => '550e8400-e29b-41d4-a716-000000008801',
                        'posyandu_id' => 2,
                        'wali_id' => '550e8400-e29b-41d4-a716-000000000104',
                        'nama' => 'Balita Lintas Wilayah',
                        'tanggal_lahir' => '2025-05-01',
                        'jenis_kelamin' => 'L',
                        'punya_kms' => true,
                        'dibuat_pada' => '2026-12-30T08:00:00Z',
                    ]],
                ], 403, 'FORBIDDEN_ACCESS',
            ],
            '03 kader1 share rujukan posyandu2' => [
                'kader1', 'POST', '/api/rujukan/{rujukanPos2}/share', ['saluran' => 'whatsapp'], 403, 'FORBIDDEN_POSYANDU',
            ],
            '04 kader1 ekspor skdn posyandu2' => [
                'kader1', 'POST', '/api/skdn/export', ['periode' => '2026-12', 'format' => 'pdf', 'posyandu_id' => 2], 403, 'FORBIDDEN_ACCESS',
            ],
            '05 kader1 tindak lanjut rujukan milik bidan' => [
                'kader1', 'PATCH', '/api/rujukan/{rujukanPos1}/tindak-lanjut', ['status_baru' => 'diterima', 'catatan' => 'Ilegal'], 403, 'FORBIDDEN_ACCESS',
            ],
            '06 kader1 akses daftar kader' => [
                'kader1', 'GET', '/api/kader', [], 403, 'FORBIDDEN_ACCESS',
            ],
            '07 kader1 buat akun kader baru' => [
                'kader1', 'POST', '/api/kader', ['username' => 'ilegal01', 'nama' => 'Ilegal', 'password' => 'Password123!', 'posyandu_id' => 1], 403, 'FORBIDDEN_ACCESS',
            ],
            '08 kader1 ubah akun kader2' => [
                'kader1', 'PATCH', '/api/kader/{kader2}', ['aktif' => false], 403, 'FORBIDDEN_ACCESS',
            ],
            '09 kader1 akses jejak audit' => [
                'kader1', 'GET', '/api/audit', [], 403, 'FORBIDDEN_ACCESS',
            ],
            '10 bidan1 akses sync pull khusus kader' => [
                'bidan1', 'GET', '/api/sync/pull', [], 403, 'FORBIDDEN_ACCESS',
            ],
            '11 bidan1 akses sync push khusus kader' => [
                'bidan1', 'POST', '/api/sync/push', ['balita' => []], 403, 'FORBIDDEN_ACCESS',
            ],
            '12 bidan2 luar wilayah tindak lanjut rujukan posyandu1' => [
                'bidan2', 'PATCH', '/api/rujukan/{rujukanPos1}/tindak-lanjut', ['status_baru' => 'diterima', 'catatan' => 'Lintas binaan'], 403, 'FORBIDDEN_ACCESS',
            ],
            '13 bidan2 luar wilayah ubah akun kader1' => [
                'bidan2', 'PATCH', '/api/kader/{kader1}', ['aktif' => false], 403, 'FORBIDDEN_ACCESS',
            ],
            '14 bidan2 luar wilayah ekspor skdn posyandu1' => [
                'bidan2', 'POST', '/api/skdn/export', ['periode' => '2026-12', 'format' => 'xlsx', 'posyandu_id' => 1], 403, 'FORBIDDEN_ACCESS',
            ],
            '15 ibu akses endpoint jejak audit' => [
                'ibu', 'GET', '/api/audit', [], 403, 'FORBIDDEN_ACCESS',
            ],
            '16 ibu akses daftar rujukan petugas' => [
                'ibu', 'GET', '/api/rujukan', [], 403, 'FORBIDDEN_ACCESS',
            ],
            '17 tamu tanpa token akses daftar kader' => [
                'guest', 'GET', '/api/kader', [], 401, 'UNAUTHENTICATED',
            ],
            '18 tamu tanpa token akses jejak audit' => [
                'guest', 'GET', '/api/audit', [], 401, 'UNAUTHENTICATED',
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    #[DataProvider('crossPrivilegeCases')]
    public function test_anti_idor_and_rbac_matrix_rejects_unauthorized_access_with_standard_meta(
        string $actor,
        string $method,
        string $pathTemplate,
        array $payload,
        int $expectedStatus,
        string $expectedCode
    ): void {
        $path = strtr($pathTemplate, [
            '{balitaPos2}' => $this->balitaPos2Id,
            '{rujukanPos1}' => $this->rujukanPos1Id,
            '{rujukanPos2}' => $this->rujukanPos2Id,
            '{kader1}' => (string) $this->kader1Id,
            '{kader2}' => (string) $this->kader2Id,
        ]);

        $token = match ($actor) {
            'kader1' => $this->kader1Token,
            'bidan1' => $this->bidan1Token,
            'bidan2' => $this->bidan2Token,
            'ibu' => $this->ibuToken,
            'guest' => null,
        };

        $this->app['auth']->forgetGuards();
        $req = $token !== null
            ? $this->withHeader('Authorization', "Bearer {$token}")
            : $this;

        $response = $req->json($method, $path, $payload);

        $response->assertStatus($expectedStatus)
            ->assertJsonStructure([
                'meta' => ['success', 'http_status', 'code', 'message', 'timestamp'],
                'data',
                'errors',
            ])
            ->assertJson([
                'meta' => [
                    'success' => false,
                    'http_status' => $expectedStatus,
                    'code' => $expectedCode,
                ],
                'data' => null,
            ]);
    }

    public function test_retention_policy_defaults_to_60_months_validates_bounds_and_disables_auto_purge(): void
    {
        $this->assertSame(60, config('cakap.retention_months'));
        $this->assertSame(60, config('cakap.retention_min_months'));
        $this->assertSame(300, config('cakap.retention_max_months'));
        $this->assertFalse(config('cakap.auto_purge_enabled'));

        $this->assertSame(60, RetentionPolicy::validateMonths(60));
        $this->assertSame(300, RetentionPolicy::validateMonths(300));

        foreach ([0, 59, 301, 600] as $invalidMonths) {
            try {
                RetentionPolicy::validateMonths($invalidMonths);
                $this->fail("RetentionPolicy seharusnya menolak nilai {$invalidMonths}.");
            } catch (InvalidArgumentException $e) {
                $this->assertStringContainsString('CAKAP_RETENTION_MONTHS', $e->getMessage());
            }
        }
    }

    public function test_encrypted_backup_and_restore_preserves_100_percent_row_counts_without_plaintext_leak(): void
    {
        $tmpDir = storage_path('app/backups/phpunit_' . uniqid('', true));
        mkdir($tmpDir, 0750, true);

        $sourceSqlite = $tmpDir . DIRECTORY_SEPARATOR . 'source.sqlite';
        $archiveEnc = $tmpDir . DIRECTORY_SEPARATOR . 'cakap_test.enc';
        $restoredSqlite = $tmpDir . DIRECTORY_SEPARATOR . 'restored.sqlite';

        try {
            touch($sourceSqlite);

            // Jalankan migrasi & seeder pada berkas SQLite sementara untuk menguji backup/restore riil
            config()->set('database.connections.sqlite_backup_src', [
                'driver' => 'sqlite',
                'database' => $sourceSqlite,
                'prefix' => '',
                'foreign_key_constraints' => true,
            ]);

            $originalDefault = config('database.default');
            config()->set('database.default', 'sqlite_backup_src');
            DB::purge('sqlite_backup_src');

            Artisan::call('migrate', ['--database' => 'sqlite_backup_src', '--force' => true]);
            Artisan::call('db:seed', ['--database' => 'sqlite_backup_src', '--class' => DatabaseSeeder::class, '--force' => true]);

            $sourceCounts = BackupEncryptedDatabase::countSqliteDomainTables($sourceSqlite);
            $this->assertGreaterThanOrEqual(20, $sourceCounts['balita']);
            $this->assertGreaterThanOrEqual(400, $sourceCounts['standar_antropometri']);

            // 1. Jalankan php artisan cakap:backup
            $backupExit = Artisan::call('cakap:backup', [
                '--source' => $sourceSqlite,
                '--output' => $archiveEnc,
            ]);
            $this->assertSame(0, $backupExit);
            $this->assertFileExists($archiveEnc);

            // 2. Pastikan berkas benar-benar terenkripsi (tidak mengandung header SQLite polos maupun nama balita)
            $encryptedBlob = (string) file_get_contents($archiveEnc);
            $this->assertStringStartsWith('CKP1', $encryptedBlob);
            $this->assertStringNotContainsString('SQLite format 3', $encryptedBlob);
            $this->assertStringNotContainsString('Bima Pratama', $encryptedBlob);
            $this->assertStringNotContainsString('3374000000000001', $encryptedBlob);

            // 3. Jalankan uji pemulihan ke berkas SQLite kosong
            $restoreExit = Artisan::call('cakap:backup', [
                '--restore' => $archiveEnc,
                '--target' => $restoredSqlite,
            ]);
            $this->assertSame(0, $restoreExit);
            $this->assertFileExists($restoredSqlite);

            $restoredCounts = BackupEncryptedDatabase::countSqliteDomainTables($restoredSqlite);
            $this->assertSame($sourceCounts, $restoredCounts);

            config()->set('database.default', $originalDefault);
            DB::purge('sqlite_backup_src');
        } finally {
            foreach ([$sourceSqlite, $archiveEnc, $restoredSqlite] as $file) {
                if (is_file($file)) {
                    @unlink($file);
                }
            }
            if (is_dir($tmpDir)) {
                @rmdir($tmpDir);
            }
        }
    }
}

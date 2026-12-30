<?php

namespace Tests\Feature;

use App\Modules\Audit\Models\JejakAudit;
use App\Modules\Audit\Services\AuditLogger;
use App\Modules\Auth\Models\Pengguna;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use LogicException;
use Tests\TestCase;

class KaderAndAuditTest extends TestCase
{
    use RefreshDatabase;

    private Pengguna $bidan;

    private string $bidanToken;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);

        $this->bidan = Pengguna::where('username', 'bidan01')->firstOrFail();
        $this->bidanToken = $this->bidan->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;
    }

    public function test_bidan_can_list_create_move_and_deactivate_kader_with_audit_and_token_revocation(): void
    {
        // 1. List kader binaan
        $listRes = $this->withHeader('Authorization', "Bearer {$this->bidanToken}")
            ->getJson('/api/kader');

        $listRes->assertStatus(200)
            ->assertJson([
                'meta' => [
                    'success' => true,
                    'http_status' => 200,
                    'code' => 'KADER_LIST_LOADED',
                ],
            ]);

        $this->assertGreaterThanOrEqual(2, count($listRes->json('data.kader')));
        $this->assertArrayNotHasKey('password_hash', $listRes->json('data.kader.0'));

        // 2. Buat kader baru
        $createRes = $this->withHeader('Authorization', "Bearer {$this->bidanToken}")
            ->postJson('/api/kader', [
                'username' => 'kader_baru01',
                'nama' => 'Kader Baru Melati',
                'password' => 'SandiAman123!',
                'posyandu_id' => 1,
            ]);

        $createRes->assertStatus(201)
            ->assertJson([
                'meta' => [
                    'success' => true,
                    'http_status' => 201,
                    'code' => 'KADER_CREATED',
                ],
                'data' => [
                    'username' => 'kader_baru01',
                    'peran' => 'kader',
                    'posyandu_id' => 1,
                    'aktif' => true,
                ],
            ]);

        $kaderId = (int) $createRes->json('data.pengguna_id');
        $this->assertDatabaseHas('jejak_audit', [
            'pengguna_id' => $this->bidan->pengguna_id,
            'jenis_aksi' => 'kelola_akun',
            'jenis_objek' => 'Pengguna',
            'objek_id' => (string) $kaderId,
        ]);

        // Kader baru dapat login dan memperoleh token aktif
        $loginRes = $this->postJson('/api/auth/login', [
            'username' => 'kader_baru01',
            'password' => 'SandiAman123!',
        ]);
        $loginRes->assertStatus(200);
        $kaderToken = $loginRes->json('data.token');

        // 3. Pindah posyandu binaan (1 -> 2)
        $this->app['auth']->forgetGuards();
        $moveRes = $this->withHeader('Authorization', "Bearer {$this->bidanToken}")
            ->patchJson("/api/kader/{$kaderId}", [
                'posyandu_id' => 2,
            ]);

        $moveRes->assertStatus(200)
            ->assertJson([
                'meta' => ['code' => 'KADER_UPDATED'],
                'data' => ['posyandu_id' => 2, 'aktif' => true],
            ]);

        // 4. Nonaktifkan kader -> seluruh token Sanctum langsung dicabut
        $this->app['auth']->forgetGuards();
        $deactivateRes = $this->withHeader('Authorization', "Bearer {$this->bidanToken}")
            ->patchJson("/api/kader/{$kaderId}", [
                'aktif' => false,
            ]);

        $deactivateRes->assertStatus(200)
            ->assertJson([
                'meta' => ['code' => 'KADER_UPDATED'],
                'data' => ['aktif' => false],
            ]);

        // Request berikutnya dengan token lama langsung ditolak 401
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$kaderToken}")
            ->getJson('/api/rujukan')
            ->assertStatus(401)
            ->assertJson(['meta' => ['code' => 'UNAUTHENTICATED']]);

        // Login ulang juga ditolak 401
        $this->postJson('/api/auth/login', [
            'username' => 'kader_baru01',
            'password' => 'SandiAman123!',
        ])->assertStatus(401)
            ->assertJson(['meta' => ['code' => 'INVALID_CREDENTIALS']]);

        // Total minimal 3 log kelola_akun untuk kader ini (create, move, deactivate)
        $kelolaCount = DB::table('jejak_audit')
            ->where('jenis_aksi', 'kelola_akun')
            ->where('objek_id', (string) $kaderId)
            ->count();
        $this->assertSame(3, $kelolaCount);
    }

    public function test_validation_and_posyandu_binaan_isolation_are_enforced(): void
    {
        // Password < 8 karakter ditolak 422
        $this->withHeader('Authorization', "Bearer {$this->bidanToken}")
            ->postJson('/api/kader', [
                'username' => 'kader_short',
                'nama' => 'Kader Pendek',
                'password' => '1234567',
                'posyandu_id' => 1,
            ])->assertStatus(422)
            ->assertJson(['meta' => ['code' => 'VALIDATION_ERROR']]);

        // Posyandu milik bidan lain ditolak 403
        $otherBidan = Pengguna::create([
            'username' => 'bidan02',
            'password_hash' => Hash::make('Password123!'),
            'nama' => 'Bidan Wilayah Lain',
            'peran' => 'bidan',
            'posyandu_id' => null,
            'aktif' => true,
        ]);

        $otherPosyanduId = DB::table('posyandu')->insertGetId([
            'nama' => 'Posyandu Anggrek 99',
            'desa' => 'Desa Sebelah',
            'rw' => 'RW 09',
            'bidan_pembina_id' => $otherBidan->pengguna_id,
        ]);

        $this->withHeader('Authorization', "Bearer {$this->bidanToken}")
            ->postJson('/api/kader', [
                'username' => 'kader_luar',
                'nama' => 'Kader Luar Wilayah',
                'password' => 'Password123!',
                'posyandu_id' => $otherPosyanduId,
            ])->assertStatus(403)
            ->assertJson(['meta' => ['code' => 'FORBIDDEN_ACCESS']]);
    }

    public function test_kader_and_ibu_roles_are_forbidden_from_kader_and_audit_endpoints(): void
    {
        $kaderToken = Pengguna::where('username', 'kader01')->firstOrFail()
            ->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;

        $ibu = Pengguna::create([
            'username' => 'ibu_demo',
            'password_hash' => Hash::make('Password123!'),
            'nama' => 'Ibu Demo',
            'peran' => 'ibu',
            'posyandu_id' => null,
            'aktif' => true,
        ]);
        $ibuToken = $ibu->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;

        foreach ([$kaderToken, $ibuToken] as $token) {
            $this->app['auth']->forgetGuards();
            $this->withHeader('Authorization', "Bearer {$token}")
                ->getJson('/api/kader')
                ->assertStatus(403)
                ->assertJson(['meta' => ['code' => 'FORBIDDEN_ACCESS']]);

            $this->app['auth']->forgetGuards();
            $this->withHeader('Authorization', "Bearer {$token}")
                ->postJson('/api/kader', [
                    'username' => 'ilegal01',
                    'nama' => 'Ilegal',
                    'password' => 'Password123!',
                    'posyandu_id' => 1,
                ])
                ->assertStatus(403)
                ->assertJson(['meta' => ['code' => 'FORBIDDEN_ACCESS']]);

            $this->app['auth']->forgetGuards();
            $this->withHeader('Authorization', "Bearer {$token}")
                ->getJson('/api/audit')
                ->assertStatus(403)
                ->assertJson(['meta' => ['code' => 'FORBIDDEN_ACCESS']]);
        }
    }

    public function test_audit_endpoint_supports_pagination_filters_and_enforces_append_only_without_nik(): void
    {
        $entry = AuditLogger::record(
            (int) $this->bidan->pengguna_id,
            'ekspor_rekap_skdn',
            'RekapSkdn',
            '2026-12',
            'Ekspor SKDN posyandu binaan; NIK 3374010101900001 tidak boleh tercatat.',
            '2026-12-20T10:00:00Z'
        );

        // Model JejakAudit menolak update & delete secara defensif
        try {
            $entry->update(['detail' => 'Diubah']);
            $this->fail('Update pada JejakAudit seharusnya melempar LogicException.');
        } catch (LogicException $e) {
            $this->assertStringContainsString('append-only', $e->getMessage());
        }

        try {
            $entry->delete();
            $this->fail('Delete pada JejakAudit seharusnya melempar LogicException.');
        } catch (LogicException $e) {
            $this->assertStringContainsString('append-only', $e->getMessage());
        }

        // Endpoint GET /api/audit default per_page = 25 + pagination
        $res = $this->withHeader('Authorization', "Bearer {$this->bidanToken}")
            ->getJson('/api/audit');

        $res->assertStatus(200)
            ->assertJson([
                'meta' => [
                    'success' => true,
                    'http_status' => 200,
                    'code' => 'AUDIT_LOGS_LOADED',
                    'pagination' => [
                        'current_page' => 1,
                        'per_page' => 25,
                    ],
                ],
            ]);

        // Filter jenis_aksi & tanggal + pastikan NIK 16 digit disensor
        $filtered = $this->withHeader('Authorization', "Bearer {$this->bidanToken}")
            ->getJson('/api/audit?jenis_aksi=ekspor_rekap_skdn&dari=2026-12-19&sampai=2026-12-21&per_page=10');

        $filtered->assertStatus(200)
            ->assertJsonPath('meta.pagination.per_page', 10)
            ->assertJsonCount(1, 'data');

        $detail = (string) $filtered->json('data.0.detail');
        $this->assertStringNotContainsString('3374010101900001', $detail);
        $this->assertStringContainsString('[DISENSOR]', $detail);

        // Tidak ada rute PUT/PATCH/DELETE pada /api/audit
        $this->withHeader('Authorization', "Bearer {$this->bidanToken}")
            ->deleteJson('/api/audit')
            ->assertStatus(405);
    }
}

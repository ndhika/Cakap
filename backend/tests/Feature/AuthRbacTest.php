<?php

namespace Tests\Feature;

use App\Modules\Auth\Models\Pengguna;
use App\Services\NikCryptoService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Tests\TestCase;

class AuthRbacTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        RateLimiter::clear('kader01|127.0.0.1');
        RateLimiter::clear('bidan01|127.0.0.1');
    }

    public function test_kader_and_bidan_can_login_and_logout_with_standard_envelope(): void
    {
        foreach (['kader01' => 'kader', 'bidan01' => 'bidan'] as $username => $expectedRole) {
            $login = $this->postJson('/api/auth/login', [
                'username' => $username,
                'password' => 'Password123!',
            ]);

            $login->assertStatus(200)
                ->assertJson([
                    'meta' => [
                        'success' => true,
                        'http_status' => 200,
                        'code' => 'AUTH_LOGIN_SUCCESS',
                        'message' => 'Berhasil masuk ke sistem CAKAP.',
                    ],
                    'data' => [
                        'token_type' => 'Bearer',
                        'expires_in_minutes' => 720,
                        'user' => [
                            'username' => $username,
                            'peran' => $expectedRole,
                        ],
                    ],
                    'errors' => null,
                ]);

            $this->assertArrayNotHasKey('password_hash', $login->json('data.user'));
            $token = $login->json('data.token');
            $this->assertNotEmpty($token);

            $this->app['auth']->forgetGuards();
            $logout = $this->withHeader('Authorization', "Bearer {$token}")
                ->postJson('/api/auth/logout');

            $logout->assertStatus(200)
                ->assertJson([
                    'meta' => [
                        'success' => true,
                        'http_status' => 200,
                        'code' => 'AUTH_LOGOUT_SUCCESS',
                        'message' => 'Sesi Anda berhasil diakhiri.',
                    ],
                    'data' => null,
                    'errors' => null,
                ]);
        }

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_login_lockout_after_five_failed_attempts(): void
    {
        $wrongPassword = 'WrongPassword999!';

        for ($i = 1; $i <= 5; $i++) {
            $this->postJson('/api/auth/login', [
                'username' => 'kader01',
                'password' => $wrongPassword,
            ])->assertStatus(401)
                ->assertJson([
                    'meta' => [
                        'success' => false,
                        'http_status' => 401,
                        'code' => 'INVALID_CREDENTIALS',
                        'message' => 'Username atau kata sandi salah, atau akun Anda sedang dinonaktifkan.',
                    ],
                ]);
        }

        $this->postJson('/api/auth/login', [
            'username' => 'kader01',
            'password' => 'Password123!',
        ])->assertStatus(429)
            ->assertJson([
                'meta' => [
                    'success' => false,
                    'http_status' => 429,
                    'code' => 'LOGIN_RATE_LIMITED',
                    'message' => 'Terlalu banyak percobaan masuk gagal. Silakan coba kembali dalam 15 menit.',
                ],
                'data' => null,
            ]);

        $audit = DB::table('jejak_audit')
            ->where('jenis_aksi', 'login_gagal_beruntun')
            ->first();

        $this->assertNotNull($audit);
        $this->assertStringNotContainsString($wrongPassword, (string) $audit->detail);
    }

    public function test_inactive_account_is_rejected_on_login_and_protected_route(): void
    {
        $kader = Pengguna::where('username', 'kader01')->firstOrFail();
        $token = $kader->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;

        $kader->update(['aktif' => false]);

        $this->postJson('/api/auth/login', [
            'username' => 'kader01',
            'password' => 'Password123!',
        ])->assertStatus(401)
            ->assertJson([
                'meta' => [
                    'success' => false,
                    'http_status' => 401,
                    'code' => 'INVALID_CREDENTIALS',
                ],
            ]);

        $this->assertDatabaseCount('personal_access_tokens', 0);

        $newToken = $kader->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;

        $this->withHeader('Authorization', "Bearer {$newToken}")
            ->getJson('/api/rujukan')
            ->assertStatus(401)
            ->assertJson([
                'meta' => [
                    'success' => false,
                    'http_status' => 401,
                    'code' => 'UNAUTHENTICATED',
                ],
            ]);

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_role_middleware_enforces_rbac(): void
    {
        $kaderToken = Pengguna::where('username', 'kader01')->firstOrFail()
            ->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;

        $bidanToken = Pengguna::where('username', 'bidan01')->firstOrFail()
            ->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;

        $this->withHeader('Authorization', "Bearer {$kaderToken}")
            ->getJson('/api/audit')
            ->assertStatus(403)
            ->assertJson([
                'meta' => [
                    'success' => false,
                    'http_status' => 403,
                    'code' => 'FORBIDDEN_ACCESS',
                    'message' => 'Akses ditolak: peran atau wilayah posyandu Anda tidak memiliki izin untuk tindakan ini.',
                ],
            ]);

        $this->withHeader('Authorization', "Bearer {$kaderToken}")
            ->getJson('/api/kader')
            ->assertStatus(403)
            ->assertJson([
                'meta' => ['code' => 'FORBIDDEN_ACCESS'],
            ]);

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$bidanToken}")
            ->getJson('/api/sync/pull')
            ->assertStatus(403)
            ->assertJson([
                'meta' => ['code' => 'FORBIDDEN_ACCESS'],
            ]);

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$bidanToken}")
            ->getJson('/api/audit')
            ->assertStatus(501)
            ->assertJson([
                'meta' => ['code' => 'ENDPOINT_NOT_IMPLEMENTED'],
            ]);
    }

    public function test_nik_crypto_service_encrypts_and_decrypts(): void
    {
        $service = app(NikCryptoService::class);
        $plainNik = '3374012345678901';

        $encryptedA = $service->encrypt($plainNik);
        $encryptedB = $service->encrypt($plainNik);

        $this->assertNotNull($encryptedA);
        $this->assertNotNull($encryptedB);
        $this->assertNotSame($plainNik, $encryptedA);
        $this->assertStringNotContainsString($plainNik, $encryptedA);
        $this->assertNotSame($encryptedA, $encryptedB);
        $this->assertSame($plainNik, $service->decrypt($encryptedA));
        $this->assertSame($plainNik, $service->decrypt($encryptedB));
        $this->assertNull($service->encrypt(null));
        $this->assertNull($service->encrypt(''));
        $this->assertNull($service->decrypt(null));
    }
}

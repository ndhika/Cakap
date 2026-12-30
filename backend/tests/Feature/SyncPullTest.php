<?php

namespace Tests\Feature;

use App\Modules\Auth\Models\Pengguna;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SyncPullTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_kader_can_pull_scoped_posyandu_data_and_standards_without_nik(): void
    {
        $kader = Pengguna::where('username', 'kader01')->firstOrFail();
        $token = $kader->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;

        $response = $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/sync/pull');

        $response->assertStatus(200)
            ->assertJson([
                'meta' => [
                    'success' => true,
                    'http_status' => 200,
                    'code' => 'SYNC_PULL_SUCCESS',
                ],
                'data' => [
                    'posyandu' => [
                        'posyandu_id' => 1,
                    ],
                ],
                'errors' => null,
            ]);

        $data = $response->json('data');
        $this->assertGreaterThan(0, count($data['balita']));
        $this->assertGreaterThan(0, count($data['wali']));
        $this->assertGreaterThan(0, count($data['penimbangan']));
        $this->assertSame(848, count($data['standar_antropometri']));

        // Pastikan isolasi wilayah posyandu terjaga (hanya posyandu_id = 1)
        foreach ($data['balita'] as $balita) {
            $this->assertSame(1, (int) $balita['posyandu_id']);
        }

        // Pastikan 0 NIK dan 0 OTP hash pada payload sinkronisasi (UU PDP)
        foreach ($data['wali'] as $wali) {
            $this->assertArrayNotHasKey('nik_terenkripsi', $wali);
            $this->assertArrayNotHasKey('nik', $wali);
            $this->assertArrayNotHasKey('otp_hash', $wali);
        }

        $rawBody = $response->getContent();
        $this->assertStringNotContainsString('3374000000000001', (string) $rawBody);
    }

    public function test_bidan_and_guest_cannot_access_sync_pull(): void
    {
        $this->getJson('/api/sync/pull')->assertStatus(401);

        $bidan = Pengguna::where('username', 'bidan01')->firstOrFail();
        $token = $bidan->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;

        $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/sync/pull')
            ->assertStatus(403)
            ->assertJson([
                'meta' => [
                    'success' => false,
                    'code' => 'FORBIDDEN_ACCESS',
                ],
            ]);
    }
}

<?php

namespace Tests\Feature;

use App\Modules\Auth\Models\Pengguna;
use App\Services\NikCryptoService;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class SyncTest extends TestCase
{
    use RefreshDatabase;

    private string $kader1Token;

    private string $bidanToken;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);

        $this->kader1Token = Pengguna::where('username', 'kader01')->firstOrFail()
            ->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;

        $this->bidanToken = Pengguna::where('username', 'bidan01')->firstOrFail()
            ->createToken('cakap-api', ['*'], now()->addMinutes(720))->plainTextToken;
    }

    public function test_kader_can_pull_only_own_posyandu_data_without_nik_or_password_leak(): void
    {
        $response = $this->withHeader('Authorization', "Bearer {$this->kader1Token}")
            ->getJson('/api/sync/pull');

        $response->assertStatus(200)
            ->assertJson([
                'meta' => [
                    'success' => true,
                    'http_status' => 200,
                    'code' => 'SYNC_PULL_SUCCESS',
                    'message' => 'Data posyandu dan tabel standar antropometri berhasil dimuat.',
                ],
                'errors' => null,
            ]);

        $data = $response->json('data');
        foreach (['wali', 'balita', 'persetujuan_wali', 'penimbangan', 'status_gizi', 'rujukan', 'standar_antropometri'] as $key) {
            $this->assertArrayHasKey($key, $data);
        }

        $this->assertNotEmpty($data['balita']);
        foreach ($data['balita'] as $balita) {
            $this->assertSame(1, $balita['posyandu_id']);
        }

        $this->assertSame(848, count($data['standar_antropometri']));

        foreach ($data['wali'] as $wali) {
            $this->assertArrayNotHasKey('nik_terenkripsi', $wali);
            $this->assertArrayNotHasKey('otp_hash', $wali);
            $this->assertArrayNotHasKey('otp_kadaluarsa', $wali);
        }

        $raw = (string) $response->getContent();
        $this->assertStringNotContainsString('3374000000000001', $raw);
        $this->assertStringNotContainsString('3374000000000002', $raw);
        $this->assertStringNotContainsString('3374000000000003', $raw);
        $this->assertStringNotContainsString('password_hash', $raw);
    }

    public function test_push_is_idempotent_zero_duplicates_recomputes_status_gizi_and_encrypts_nik(): void
    {
        $waliId = '550e8400-e29b-41d4-a716-100000000001';
        $balitaId = '550e8400-e29b-41d4-a716-100000000002';
        $persetujuanId = '550e8400-e29b-41d4-a716-100000000003';
        $timbang1Id = '550e8400-e29b-41d4-a716-100000000004';
        $timbang2Id = '550e8400-e29b-41d4-a716-100000000005';
        $rujukanId = '550e8400-e29b-41d4-a716-100000000006';
        $plainNik = '3374099999990001';

        $payload = [
            'wali' => [[
                'wali_id' => $waliId,
                'nama' => 'Ibu Sync Test',
                'telepon' => '081299990001',
                'nik' => $plainNik,
                'hubungan' => 'Ibu',
            ]],
            'balita' => [[
                'balita_id' => $balitaId,
                'nama' => 'Anak Sync Test',
                'tanggal_lahir' => '2025-01-15',
                'jenis_kelamin' => 'L',
                'posyandu_id' => 1,
                'wali_id' => $waliId,
                'punya_kms' => true,
                'dibuat_pada' => '2026-01-15T08:00:00+07:00',
            ]],
            'persetujuan' => [[
                'persetujuan_id' => $persetujuanId,
                'balita_id' => $balitaId,
                'wali_id' => $waliId,
                'versi_teks' => 'v1',
                'disetujui_pada' => '2026-01-15T08:05:00+07:00',
            ]],
            'penimbangan' => [
                [
                    'penimbangan_id' => $timbang1Id,
                    'balita_id' => $balitaId,
                    'tanggal_timbang' => '2026-01-20',
                    'berat_kg' => 9.60,
                    'tinggi_cm' => 75.5,
                    'posisi_ukur' => 'terlentang',
                    'dibuat_pada' => '2026-01-20T09:00:00+07:00',
                ],
                [
                    'penimbangan_id' => $timbang2Id,
                    'balita_id' => $balitaId,
                    'tanggal_timbang' => '2026-02-20',
                    'berat_kg' => 9.90,
                    'tinggi_cm' => 76.5,
                    'posisi_ukur' => 'terlentang',
                    'dibuat_pada' => '2026-02-20T09:00:00+07:00',
                ],
            ],
            'rujukan' => [[
                'rujukan_id' => $rujukanId,
                'kode_tiket' => 'TKT-SY0001',
                'balita_id' => $balitaId,
                'penimbangan_id' => $timbang2Id,
                'alasan' => 'Pemantauan pertumbuhan',
                'status_kirim' => 'belum',
                'diterbitkan_pada' => '2026-02-20T09:10:00+07:00',
            ]],
        ];

        $first = $this->withHeader('Authorization', "Bearer {$this->kader1Token}")
            ->postJson('/api/sync/push', $payload);

        $first->assertStatus(200)
            ->assertJson([
                'meta' => [
                    'success' => true,
                    'http_status' => 200,
                    'code' => 'SYNC_PUSH_COMPLETED',
                    'message' => 'Sinkronisasi data berhasil tanpa duplikasi.',
                ],
                'data' => [
                    'ticket_updates' => [],
                    'conflicts' => [],
                ],
                'errors' => null,
            ]);

        $this->assertCount(6, $first->json('data.synced_ids'));
        $this->assertStringNotContainsString($plainNik, (string) $first->getContent());

        // NIK terenkripsi di DB dan bisa didekripsi server
        $storedWali = DB::table('wali')->where('wali_id', $waliId)->first();
        $this->assertNotNull($storedWali->nik_terenkripsi);
        $this->assertStringNotContainsString($plainNik, (string) $storedWali->nik_terenkripsi);
        $this->assertSame($plainNik, app(NikCryptoService::class)->decrypt($storedWali->nik_terenkripsi));

        // diterima_server_pada terisi & status_gizi dihitung ulang di server
        $t1 = DB::table('penimbangan')->where('penimbangan_id', $timbang1Id)->first();
        $t2 = DB::table('penimbangan')->where('penimbangan_id', $timbang2Id)->first();
        $r = DB::table('rujukan')->where('rujukan_id', $rujukanId)->first();
        $this->assertNotNull($t1->diterima_server_pada);
        $this->assertNotNull($t2->diterima_server_pada);
        $this->assertNotNull($r->diterima_server_pada);

        $sg1 = DB::table('status_gizi')->where('penimbangan_id', $timbang1Id)->first();
        $sg2 = DB::table('status_gizi')->where('penimbangan_id', $timbang2Id)->first();
        $this->assertNotNull($sg1);
        $this->assertNotNull($sg2);
        $this->assertNotNull($sg1->z_bbu);
        $this->assertNotNull($sg2->z_bbu);
        $this->assertSame('BELUM', $sg1->naik_tidak);
        $this->assertSame('N', $sg2->naik_tidak);

        // Snapshot jumlah baris sebelum push ulang
        $countsBefore = [
            'wali' => DB::table('wali')->count(),
            'balita' => DB::table('balita')->count(),
            'persetujuan_wali' => DB::table('persetujuan_wali')->count(),
            'penimbangan' => DB::table('penimbangan')->count(),
            'status_gizi' => DB::table('status_gizi')->count(),
            'rujukan' => DB::table('rujukan')->count(),
        ];

        // Retry identik ke-2: 0 duplikat
        $second = $this->withHeader('Authorization', "Bearer {$this->kader1Token}")
            ->postJson('/api/sync/push', $payload);
        $second->assertStatus(200)->assertJson(['meta' => ['code' => 'SYNC_PUSH_COMPLETED']]);

        foreach ($countsBefore as $table => $count) {
            $this->assertSame($count, DB::table($table)->count(), "Duplikat ditemukan pada tabel {$table}.");
        }

        // Retry ke-3 tanpa field nik: nik_terenkripsi tetap terjaga
        $payloadWithoutNik = $payload;
        unset($payloadWithoutNik['wali'][0]['nik']);
        $this->withHeader('Authorization', "Bearer {$this->kader1Token}")
            ->postJson('/api/sync/push', $payloadWithoutNik)
            ->assertStatus(200);

        $storedWaliAfter = DB::table('wali')->where('wali_id', $waliId)->first();
        $this->assertSame($plainNik, app(NikCryptoService::class)->decrypt($storedWaliAfter->nik_terenkripsi));
    }

    public function test_push_resolves_rujukan_kode_tiket_collision_and_reports_ticket_updates(): void
    {
        $balitaId = '550e8400-e29b-41d4-a716-000000000201'; // Posyandu 1 seeded
        $timbangId = '550e8400-e29b-41d4-a716-200000000001';
        $rujukanId = '550e8400-e29b-41d4-a716-200000000002';

        $response = $this->withHeader('Authorization', "Bearer {$this->kader1Token}")
            ->postJson('/api/sync/push', [
                'penimbangan' => [[
                    'penimbangan_id' => $timbangId,
                    'balita_id' => $balitaId,
                    'tanggal_timbang' => '2026-03-10',
                    'berat_kg' => 9.00,
                    'tinggi_cm' => 77.5,
                    'posisi_ukur' => 'terlentang',
                ]],
                'rujukan' => [[
                    'rujukan_id' => $rujukanId,
                    'kode_tiket' => 'TKT-7F3A12', // bentrok dengan seed
                    'balita_id' => $balitaId,
                    'penimbangan_id' => $timbangId,
                    'alasan' => 'Bentrok kode tiket uji',
                ]],
            ]);

        $response->assertStatus(200)
            ->assertJson(['meta' => ['code' => 'SYNC_PUSH_COMPLETED']]);

        $updates = $response->json('data.ticket_updates');
        $this->assertCount(1, $updates);
        $this->assertSame($rujukanId, $updates[0]['rujukan_id']);
        $this->assertSame('TKT-7F3A12', $updates[0]['old_kode_tiket']);
        $this->assertMatchesRegularExpression('/^TKT-[A-Z0-9]{6}$/', $updates[0]['new_kode_tiket']);
        $this->assertNotSame('TKT-7F3A12', $updates[0]['new_kode_tiket']);

        $this->assertSame(
            $updates[0]['new_kode_tiket'],
            DB::table('rujukan')->where('rujukan_id', $rujukanId)->value('kode_tiket')
        );
    }

    public function test_push_rejects_201_items_with_422_sync_batch_too_large(): void
    {
        $waliBefore = DB::table('wali')->count();
        $waliItems = [];
        for ($i = 1; $i <= 201; $i++) {
            $waliItems[] = [
                'wali_id' => sprintf('550e8400-e29b-41d4-a716-30000000%04d', $i),
                'nama' => "Wali Batch {$i}",
            ];
        }

        $this->withHeader('Authorization', "Bearer {$this->kader1Token}")
            ->postJson('/api/sync/push', ['wali' => $waliItems])
            ->assertStatus(422)
            ->assertJson([
                'meta' => [
                    'success' => false,
                    'http_status' => 422,
                    'code' => 'SYNC_BATCH_TOO_LARGE',
                ],
                'data' => null,
            ]);

        $this->assertSame($waliBefore, DB::table('wali')->count());
    }

    public function test_push_rejects_cross_posyandu_idor_with_403_and_rolls_back(): void
    {
        $newWaliId = '550e8400-e29b-41d4-a716-400000000001';
        $newBalitaId = '550e8400-e29b-41d4-a716-400000000002';

        $this->withHeader('Authorization', "Bearer {$this->kader1Token}")
            ->postJson('/api/sync/push', [
                'wali' => [[
                    'wali_id' => $newWaliId,
                    'nama' => 'Wali IDOR',
                ]],
                'balita' => [[
                    'balita_id' => $newBalitaId,
                    'nama' => 'Balita IDOR',
                    'tanggal_lahir' => '2025-05-01',
                    'jenis_kelamin' => 'P',
                    'posyandu_id' => 2,
                    'wali_id' => $newWaliId,
                ]],
            ])
            ->assertStatus(403)
            ->assertJson(['meta' => ['code' => 'FORBIDDEN_ACCESS']]);

        $this->assertDatabaseMissing('wali', ['wali_id' => $newWaliId]);

        $this->app['auth']->forgetGuards();
        $penimbanganId = '550e8400-e29b-41d4-a716-400000000003';
        $this->withHeader('Authorization', "Bearer {$this->kader1Token}")
            ->postJson('/api/sync/push', [
                'penimbangan' => [[
                    'penimbangan_id' => $penimbanganId,
                    'balita_id' => '550e8400-e29b-41d4-a716-000000000204', // Posyandu 2 seeded
                    'tanggal_timbang' => '2026-03-01',
                    'berat_kg' => 8.50,
                    'tinggi_cm' => 76.0,
                    'posisi_ukur' => 'terlentang',
                ]],
            ])
            ->assertStatus(403)
            ->assertJson(['meta' => ['code' => 'FORBIDDEN_ACCESS']]);

        $this->assertDatabaseMissing('penimbangan', ['penimbangan_id' => $penimbanganId]);
    }

    public function test_bidan_is_rejected_on_sync_pull_and_push_with_403(): void
    {
        $this->withHeader('Authorization', "Bearer {$this->bidanToken}")
            ->getJson('/api/sync/pull')
            ->assertStatus(403)
            ->assertJson(['meta' => ['code' => 'FORBIDDEN_ACCESS']]);

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$this->bidanToken}")
            ->postJson('/api/sync/push', ['wali' => []])
            ->assertStatus(403)
            ->assertJson(['meta' => ['code' => 'FORBIDDEN_ACCESS']]);
    }
}

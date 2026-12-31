<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Modules\Auth\Models\Pengguna;
use App\Services\NikCryptoService;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RujukanStateMachineTest extends TestCase
{
    use RefreshDatabase;

    private const SAMPLE_NIK = '3374011203240001';

    /**
     * @return array<string, mixed>
     */
    private function seedFixture(): array
    {
        $passwordHash = Hash::make('Password123!');
        $nikCrypto = app(NikCryptoService::class);

        $bidan1 = Pengguna::query()->create([
            'username' => 'bidan_satu',
            'password_hash' => $passwordHash,
            'nama' => 'Bidan Pembina Satu',
            'peran' => 'bidan',
            'posyandu_id' => null,
            'aktif' => true,
        ]);

        $bidan2 = Pengguna::query()->create([
            'username' => 'bidan_dua',
            'password_hash' => $passwordHash,
            'nama' => 'Bidan Pembina Dua',
            'peran' => 'bidan',
            'posyandu_id' => null,
            'aktif' => true,
        ]);

        $pos1 = DB::table('posyandu')->insertGetId([
            'nama' => 'Posyandu Melati 01',
            'desa' => 'Desa Sukamaju',
            'rw' => 'RW 01',
            'bidan_pembina_id' => $bidan1->pengguna_id,
        ]);

        $pos2 = DB::table('posyandu')->insertGetId([
            'nama' => 'Posyandu Mawar 02',
            'desa' => 'Desa Sukamaju',
            'rw' => 'RW 02',
            'bidan_pembina_id' => $bidan1->pengguna_id,
        ]);

        $pos3 = DB::table('posyandu')->insertGetId([
            'nama' => 'Posyandu Kenanga 03',
            'desa' => 'Desa Lain',
            'rw' => 'RW 03',
            'bidan_pembina_id' => $bidan2->pengguna_id,
        ]);

        $kader1 = Pengguna::query()->create([
            'username' => 'kader_satu',
            'password_hash' => $passwordHash,
            'nama' => 'Kader Melati',
            'peran' => 'kader',
            'posyandu_id' => $pos1,
            'aktif' => true,
        ]);

        $kader2 = Pengguna::query()->create([
            'username' => 'kader_dua',
            'password_hash' => $passwordHash,
            'nama' => 'Kader Mawar',
            'peran' => 'kader',
            'posyandu_id' => $pos2,
            'aktif' => true,
        ]);

        $kader3 = Pengguna::query()->create([
            'username' => 'kader_tiga',
            'password_hash' => $passwordHash,
            'nama' => 'Kader Kenanga',
            'peran' => 'kader',
            'posyandu_id' => $pos3,
            'aktif' => true,
        ]);

        $waliId = (string) Str::uuid();
        DB::table('wali')->insert([
            'wali_id' => $waliId,
            'nama' => 'Ibu Rahasia',
            'telepon' => '081200009999',
            'nik_terenkripsi' => $nikCrypto->encrypt(self::SAMPLE_NIK),
            'hubungan' => 'Ibu',
        ]);

        $now = CarbonImmutable::now();

        $createTicket = function (
            int $posyanduId,
            int $diterbitkanOleh,
            string $namaBalita,
            string $kodeTiket,
            string $status,
            int $hoursAgo
        ) use ($waliId, $now): array {
            $balitaId = (string) Str::uuid();
            DB::table('balita')->insert([
                'balita_id' => $balitaId,
                'nama' => $namaBalita,
                'tanggal_lahir' => $now->subMonths(14)->format('Y-m-d'),
                'jenis_kelamin' => 'L',
                'posyandu_id' => $posyanduId,
                'wali_id' => $waliId,
                'punya_kms' => true,
                'dibuat_pada' => $now->subMonths(3)->toIso8601String(),
            ]);

            $penimbanganId = (string) Str::uuid();
            DB::table('penimbangan')->insert([
                'penimbangan_id' => $penimbanganId,
                'balita_id' => $balitaId,
                'tanggal_timbang' => $now->subHours($hoursAgo)->format('Y-m-d'),
                'berat_kg' => 8.40,
                'tinggi_cm' => 74.50,
                'posisi_ukur' => 'terlentang',
                'umur_bulan' => 14,
                'dicatat_oleh' => $diterbitkanOleh,
                'dibuat_pada' => $now->subHours($hoursAgo)->toIso8601String(),
                'diterima_server_pada' => $now->subHours($hoursAgo)->toIso8601String(),
            ]);

            DB::table('status_gizi')->insert([
                'penimbangan_id' => $penimbanganId,
                'z_bbu' => -2.50,
                'z_tbu' => -1.20,
                'z_bbtb' => -2.10,
                'kategori_bbu' => 'Berat badan kurang',
                'kategori_tbu' => 'Normal',
                'kategori_bbtb' => 'Gizi kurang',
                'naik_tidak' => 'T',
                'dua_t' => true,
                'bgm' => false,
                'perlu_rujukan' => true,
                'alasan_rujukan' => '2T + BB/PB < -2 SD',
                'versi_standar' => 'PMK-2-2020',
            ]);

            $rujukanId = (string) Str::uuid();
            $publishedAt = $now->subHours($hoursAgo)->toIso8601String();
            DB::table('rujukan')->insert([
                'rujukan_id' => $rujukanId,
                'kode_tiket' => $kodeTiket,
                'balita_id' => $balitaId,
                'penimbangan_id' => $penimbanganId,
                'alasan' => '2T + BB/PB < -2 SD',
                'status' => $status,
                'status_kirim' => 'terkirim',
                'dikirim_pada' => $publishedAt,
                'diterbitkan_oleh' => $diterbitkanOleh,
                'diterbitkan_pada' => $publishedAt,
                'diterima_server_pada' => $publishedAt,
                'diterima_pada' => in_array($status, ['diterima', 'ditindaklanjuti', 'selesai'], true) ? $now->subHours(max(1, $hoursAgo - 2))->toIso8601String() : null,
                'selesai_pada' => $status === 'selesai' ? $now->subHour()->toIso8601String() : null,
            ]);

            return [
                'rujukan_id' => $rujukanId,
                'balita_id' => $balitaId,
                'kode_tiket' => $kodeTiket,
                'nama_balita' => $namaBalita,
            ];
        };

        // Posyandu 1 (bidan1): 1 tiket > 7 hari (TERTUNDA), 1 tiket <= 7 hari (baru)
        $tTertunda = $createTicket($pos1, $kader1->pengguna_id, 'Bima Pratama Rahasia', 'TKT-OLD001', 'diterbitkan', 200);
        $tBaru = $createTicket($pos1, $kader1->pengguna_id, 'Raka Aditya Rahasia', 'TKT-NEW002', 'diterbitkan', 24);
        // Posyandu 2 (bidan1): 1 tiket diterima (> 7 hari, tetapi status bukan 'diterbitkan' -> is_tertunda false)
        $tDiterima = $createTicket($pos2, $kader2->pengguna_id, 'Siti Nabila Rahasia', 'TKT-ACC003', 'diterima', 240);
        // Posyandu 3 (bidan2): tidak boleh terlihat oleh bidan1 atau kader1
        $tLain = $createTicket($pos3, $kader3->pengguna_id, 'Danu Wijaya Rahasia', 'TKT-OTH004', 'diterbitkan', 220);

        return compact('bidan1', 'bidan2', 'kader1', 'kader2', 'tTertunda', 'tBaru', 'tDiterima', 'tLain', 'passwordHash');
    }

    public function test_bidan_melihat_antrean_terurut_umur_flag_tertunda_terisolasi_dan_zero_pii(): void
    {
        $fx = $this->seedFixture();
        Sanctum::actingAs($fx['bidan1']);

        $res = $this->getJson('/api/rujukan');

        $res->assertOk()
            ->assertJsonPath('meta.code', 'REFERRAL_LIST_LOADED')
            ->assertJsonPath('meta.summary.total', 3)
            ->assertJsonPath('meta.summary.tertunda', 1)
            ->assertJsonCount(3, 'data');

        // Urutan umur tertua ke terbaru: TKT-ACC003 (240j), TKT-OLD001 (200j), TKT-NEW002 (24j)
        $codes = array_column($res->json('data'), 'kode_tiket');
        $this->assertSame(['TKT-ACC003', 'TKT-OLD001', 'TKT-NEW002'], $codes);

        // Hanya status diterbitkan & > 168 jam yang ber-flag TERTUNDA
        $byCode = collect($res->json('data'))->keyBy('kode_tiket');
        $this->assertFalse($byCode['TKT-ACC003']['is_tertunda']);
        $this->assertNull($byCode['TKT-ACC003']['flag_tertunda']);

        $this->assertTrue($byCode['TKT-OLD001']['is_tertunda']);
        $this->assertSame('REFERRAL_DELAYED_FLAG', $byCode['TKT-OLD001']['flag_tertunda']);
        $this->assertSame('BPR', $byCode['TKT-OLD001']['inisial_balita']);

        $this->assertFalse($byCode['TKT-NEW002']['is_tertunda']);
        $this->assertNull($byCode['TKT-NEW002']['flag_tertunda']);

        // Zero PII Leak
        $raw = (string) $res->getContent();
        $this->assertStringNotContainsString(self::SAMPLE_NIK, $raw);
        $this->assertStringNotContainsString($fx['passwordHash'], $raw);
        $this->assertStringNotContainsString('password_hash', $raw);
        $this->assertStringNotContainsString('nik_terenkripsi', $raw);
        $this->assertStringNotContainsString('Bima Pratama Rahasia', $raw);
        $this->assertStringNotContainsString('TKT-OTH004', $raw);

        // Filter status & kode_tiket
        $this->getJson('/api/rujukan?status=diterbitkan')
            ->assertOk()
            ->assertJsonPath('meta.summary.total', 2)
            ->assertJsonPath('meta.summary.tertunda', 1);

        $this->getJson('/api/rujukan?kode_tiket=old001')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.kode_tiket', 'TKT-OLD001');
    }

    public function test_kader_hanya_melihat_tiket_posyandu_miliknya(): void
    {
        $fx = $this->seedFixture();
        Sanctum::actingAs($fx['kader1']);

        $res = $this->getJson('/api/rujukan');

        $res->assertOk()
            ->assertJsonPath('meta.code', 'REFERRAL_LIST_LOADED')
            ->assertJsonPath('meta.summary.total', 2);

        $codes = array_column($res->json('data'), 'kode_tiket');
        $this->assertSame(['TKT-OLD001', 'TKT-NEW002'], $codes);
    }

    public function test_kader_dan_bidan_non_pembina_ditolak_403_saat_tindak_lanjut(): void
    {
        $fx = $this->seedFixture();
        $rujukanId = $fx['tBaru']['rujukan_id'];

        // Kader ditolak 403
        Sanctum::actingAs($fx['kader1']);
        $this->patchJson("/api/rujukan/{$rujukanId}/tindak-lanjut", [
            'status' => 'diterima',
            'catatan' => 'Mencoba ubah dari akun kader',
        ])->assertForbidden()
            ->assertJsonPath('meta.code', 'FORBIDDEN_ACCESS');

        // Bidan non-pembina ditolak 403 (bahkan sebelum validasi catatan 422)
        Sanctum::actingAs($fx['bidan2']);
        $this->patchJson("/api/rujukan/{$rujukanId}/tindak-lanjut", [
            'status' => 'diterima',
            'catatan' => '',
        ])->assertForbidden()
            ->assertJsonPath('meta.code', 'FORBIDDEN_ACCESS');

        $this->assertSame(0, DB::table('tindak_lanjut')->count());
        $this->assertSame(0, DB::table('jejak_audit')->count());
        $this->assertDatabaseHas('rujukan', [
            'rujukan_id' => $rujukanId,
            'status' => 'diterbitkan',
        ]);
    }

    public function test_catatan_kosong_ditolak_422_followup_note_required(): void
    {
        $fx = $this->seedFixture();
        $rujukanId = $fx['tBaru']['rujukan_id'];
        Sanctum::actingAs($fx['bidan1']);

        $this->patchJson("/api/rujukan/{$rujukanId}/tindak-lanjut", [
            'status' => 'diterima',
            'catatan' => '   ',
        ])->assertStatus(422)
            ->assertJsonPath('meta.code', 'FOLLOWUP_NOTE_REQUIRED');

        $this->assertSame(0, DB::table('tindak_lanjut')->count());
        $this->assertSame(0, DB::table('jejak_audit')->count());
    }

    public function test_transisi_ilegal_dan_status_final_ditolak_409(): void
    {
        $fx = $this->seedFixture();
        Sanctum::actingAs($fx['bidan1']);

        $idTerbit = $fx['tBaru']['rujukan_id'];
        $idDiterima = $fx['tDiterima']['rujukan_id'];

        // Loncat: diterbitkan -> selesai & diterbitkan -> ditindaklanjuti
        foreach (['selesai', 'ditindaklanjuti'] as $badNext) {
            $this->patchJson("/api/rujukan/{$idTerbit}/tindak-lanjut", [
                'status' => $badNext,
                'catatan' => 'Coba loncat status',
            ])->assertStatus(409)
                ->assertJsonPath('meta.code', 'INVALID_STATUS_TRANSITION');
        }

        // Mundur: diterima -> diterbitkan
        $this->patchJson("/api/rujukan/{$idDiterima}/tindak-lanjut", [
            'status' => 'diterbitkan',
            'catatan' => 'Coba mundur status',
        ])->assertStatus(409)
            ->assertJsonPath('meta.code', 'INVALID_STATUS_TRANSITION');

        $this->assertSame(0, DB::table('tindak_lanjut')->count());
        $this->assertSame(0, DB::table('jejak_audit')->count());

        // Set status final via pembatalan valid -> lalu coba ubah lagi wajib 409
        $this->patchJson("/api/rujukan/{$idDiterima}/tindak-lanjut", [
            'status' => 'dibatalkan',
            'catatan' => 'Orang tua pindah domisili sebelum tindak lanjut.',
        ])->assertOk()
            ->assertJsonPath('meta.code', 'FOLLOWUP_SAVED');

        $this->patchJson("/api/rujukan/{$idDiterima}/tindak-lanjut", [
            'status' => 'diterima',
            'catatan' => 'Coba buka kembali tiket batal.',
        ])->assertStatus(409)
            ->assertJsonPath('meta.code', 'INVALID_STATUS_TRANSITION');

        $this->assertSame(1, DB::table('jejak_audit')->where('objek_id', $idDiterima)->count());
    }

    public function test_alur_penuh_valid_dan_status_final_selesai_mencatat_audit_append_only(): void
    {
        $fx = $this->seedFixture();
        $rujukanId = $fx['tTertunda']['rujukan_id'];
        Sanctum::actingAs($fx['bidan1']);

        $steps = [
            ['diterima', 'Tiket diterima di puskesmas pembantu.'],
            ['ditindaklanjuti', 'Konfirmasi ukur ulang dan konseling MPASI padat gizi.'],
            ['selesai', 'Evaluasi akhir menunjukkan perbaikan berat badan.'],
        ];

        foreach ($steps as [$nextStatus, $note]) {
            $res = $this->patchJson("/api/rujukan/{$rujukanId}/tindak-lanjut", [
                'status' => $nextStatus,
                'catatan' => $note,
            ]);

            $res->assertOk()
                ->assertJsonPath('meta.code', 'FOLLOWUP_SAVED')
                ->assertJsonPath('data.rujukan.status', $nextStatus)
                ->assertJsonPath('data.tindak_lanjut.status_baru', $nextStatus);

            $raw = (string) $res->getContent();
            $this->assertStringNotContainsString(self::SAMPLE_NIK, $raw);
            $this->assertStringNotContainsString('password_hash', $raw);
        }

        $row = DB::table('rujukan')->where('rujukan_id', $rujukanId)->first();
        $this->assertSame('selesai', $row->status);
        $this->assertNotNull($row->diterima_pada);
        $this->assertNotNull($row->selesai_pada);

        $this->assertSame(3, DB::table('tindak_lanjut')->where('rujukan_id', $rujukanId)->count());
        $audits = DB::table('jejak_audit')
            ->where('objek_id', $rujukanId)
            ->where('jenis_aksi', 'ubah_status_rujukan')
            ->get();
        $this->assertCount(3, $audits);

        foreach ($audits as $audit) {
            $this->assertSame('Rujukan', $audit->jenis_objek);
            $this->assertStringNotContainsString(self::SAMPLE_NIK, (string) $audit->detail);
        }

        // Status final selesai menolak semua perubahan lanjutan
        foreach (['dibatalkan', 'ditindaklanjuti'] as $afterFinal) {
            $this->patchJson("/api/rujukan/{$rujukanId}/tindak-lanjut", [
                'status' => $afterFinal,
                'catatan' => 'Tidak boleh berubah setelah selesai.',
            ])->assertStatus(409)
                ->assertJsonPath('meta.code', 'INVALID_STATUS_TRANSITION');
        }

        $this->assertSame(3, DB::table('jejak_audit')->where('objek_id', $rujukanId)->count());
    }
}

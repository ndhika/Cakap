<?php

namespace App\Modules\Penimbangan\Services;

use App\Modules\Auth\Models\Pengguna;
use App\Services\AntropometriService;
use App\Services\NikCryptoService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SyncService
{
    public function __construct(
        private readonly AntropometriService $antropometri,
        private readonly NikCryptoService $nikCrypto
    ) {}

    /**
     * Tarik snapshot data khusus posyandu kader + seluruh tabel standar antropometri.
     * Field sensitif (nik_terenkripsi, otp_*) tidak pernah diekspos ke klien.
     *
     * @return array<string, mixed>
     */
    public function pull(Pengguna $user): array
    {
        $posyanduId = (int) $user->posyandu_id;

        $posyanduRow = DB::table('posyandu')
            ->select('posyandu_id', 'nama', 'desa', 'rw')
            ->where('posyandu_id', $posyanduId)
            ->first();

        $posyandu = $posyanduRow === null ? null : [
            'posyandu_id' => (int) $posyanduRow->posyandu_id,
            'nama' => $posyanduRow->nama,
            'desa' => $posyanduRow->desa,
            'rw' => $posyanduRow->rw,
        ];

        $balitaRows = DB::table('balita')
            ->where('posyandu_id', $posyanduId)
            ->orderBy('balita_id')
            ->get()
            ->map(static function (object $row): array {
                return [
                    'balita_id' => $row->balita_id,
                    'nama' => $row->nama,
                    'tanggal_lahir' => $row->tanggal_lahir,
                    'jenis_kelamin' => $row->jenis_kelamin,
                    'posyandu_id' => (int) $row->posyandu_id,
                    'wali_id' => $row->wali_id,
                    'punya_kms' => (bool) $row->punya_kms,
                    'dibuat_pada' => $row->dibuat_pada,
                ];
            })
            ->all();

        $balitaIds = array_column($balitaRows, 'balita_id');
        $waliIds = array_values(array_unique(array_column($balitaRows, 'wali_id')));

        $waliRows = [];
        $persetujuanRows = [];
        $penimbanganRows = [];
        $statusGiziRows = [];
        $rujukanRows = [];

        if ($balitaIds !== []) {
            $waliRows = DB::table('wali')
                ->whereIn('wali_id', $waliIds)
                ->orderBy('wali_id')
                ->get(['wali_id', 'nama', 'telepon', 'hubungan'])
                ->map(static fn (object $row): array => (array) $row)
                ->all();

            $persetujuanRows = DB::table('persetujuan_wali')
                ->whereIn('balita_id', $balitaIds)
                ->orderBy('persetujuan_id')
                ->get()
                ->map(static fn (object $row): array => (array) $row)
                ->all();

            $penimbanganRows = DB::table('penimbangan')
                ->whereIn('balita_id', $balitaIds)
                ->orderBy('tanggal_timbang')
                ->orderBy('penimbangan_id')
                ->get()
                ->map(static fn (object $row): array => (array) $row)
                ->all();

            $penimbanganIds = array_column($penimbanganRows, 'penimbangan_id');
            if ($penimbanganIds !== []) {
                $statusGiziRows = DB::table('status_gizi')
                    ->whereIn('penimbangan_id', $penimbanganIds)
                    ->orderBy('penimbangan_id')
                    ->get()
                    ->map(static function (object $row): array {
                        $data = (array) $row;
                        $data['dua_t'] = (bool) $data['dua_t'];
                        $data['bgm'] = (bool) $data['bgm'];
                        $data['perlu_rujukan'] = (bool) $data['perlu_rujukan'];

                        return $data;
                    })
                    ->all();
            }

            $rujukanRows = DB::table('rujukan')
                ->whereIn('balita_id', $balitaIds)
                ->orderBy('diterbitkan_pada')
                ->orderBy('rujukan_id')
                ->get()
                ->map(static fn (object $row): array => (array) $row)
                ->all();
        }

        $standarRows = DB::table('standar_antropometri')
            ->orderBy('standar_id')
            ->get()
            ->map(static fn (object $row): array => (array) $row)
            ->all();

        return [
            'posyandu' => $posyandu,
            'synced_at' => now()->toIso8601String(),
            'wali' => $waliRows,
            'balita' => $balitaRows,
            'persetujuan_wali' => $persetujuanRows,
            'penimbangan' => $penimbanganRows,
            'status_gizi' => $statusGiziRows,
            'rujukan' => $rujukanRows,
            'standar_antropometri' => $standarRows,
        ];
    }

    /**
     * Sinkronisasi push idempoten berbasis UUID di dalam DB::transaction
     * dengan urutan wajib: wali -> balita -> persetujuan -> penimbangan -> rujukan.
     *
     * @param array<string, mixed> $payload
     * @return array{synced_ids: array<int, string>, ticket_updates: array<int, array<string, string>>, conflicts: array<int, array<string, mixed>>}
     */
    public function push(Pengguna $user, array $payload): array
    {
        $posyanduId = (int) $user->posyandu_id;
        $penggunaId = (int) $user->pengguna_id;
        $nowIso = now()->toIso8601String();

        $waliItems = is_array($payload['wali'] ?? null) ? $payload['wali'] : [];
        $balitaItems = is_array($payload['balita'] ?? null) ? $payload['balita'] : [];
        $persetujuanItems = is_array($payload['persetujuan'] ?? null) ? $payload['persetujuan'] : [];
        $penimbanganItems = is_array($payload['penimbangan'] ?? null) ? $payload['penimbangan'] : [];
        $rujukanItems = is_array($payload['rujukan'] ?? null) ? $payload['rujukan'] : [];

        $syncedIds = [];
        $ticketUpdates = [];
        $conflicts = [];

        DB::transaction(function () use (
            $posyanduId,
            $penggunaId,
            $nowIso,
            $waliItems,
            $balitaItems,
            $persetujuanItems,
            $penimbanganItems,
            $rujukanItems,
            &$syncedIds,
            &$ticketUpdates,
            &$conflicts
        ): void {
            // 1. WALI
            $incomingWaliIdsForPosyandu = [];
            foreach ($balitaItems as $balitaItem) {
                if ((int) $balitaItem['posyandu_id'] === $posyanduId) {
                    $incomingWaliIdsForPosyandu[(string) $balitaItem['wali_id']] = true;
                }
            }

            foreach ($waliItems as $item) {
                $waliId = (string) $item['wali_id'];
                $existing = DB::table('wali')->where('wali_id', $waliId)->first();

                if ($existing !== null && ! isset($incomingWaliIdsForPosyandu[$waliId])) {
                    $linkedOwnPosyandu = DB::table('balita')
                        ->where('wali_id', $waliId)
                        ->where('posyandu_id', $posyanduId)
                        ->exists();
                    $linkedOtherPosyandu = DB::table('balita')
                        ->where('wali_id', $waliId)
                        ->where('posyandu_id', '!=', $posyanduId)
                        ->exists();

                    if (! $linkedOwnPosyandu && $linkedOtherPosyandu) {
                        throw new AuthorizationException('Wali bukan milik wilayah posyandu Anda.');
                    }
                }

                $telepon = isset($item['telepon']) && trim((string) $item['telepon']) !== ''
                    ? trim((string) $item['telepon'])
                    : null;

                $nikPlain = isset($item['nik']) && trim((string) $item['nik']) !== ''
                    ? trim((string) $item['nik'])
                    : null;

                $nikEncrypted = $nikPlain !== null
                    ? $this->nikCrypto->encrypt($nikPlain)
                    : ($existing?->nik_terenkripsi ?? null);

                DB::table('wali')->updateOrInsert(
                    ['wali_id' => $waliId],
                    [
                        'nama' => (string) $item['nama'],
                        'telepon' => $telepon,
                        'nik_terenkripsi' => $nikEncrypted,
                        'hubungan' => $item['hubungan'] ?? ($existing?->hubungan ?? null),
                    ]
                );

                $syncedIds[] = $waliId;
            }

            // 2. BALITA
            foreach ($balitaItems as $item) {
                if ((int) $item['posyandu_id'] !== $posyanduId) {
                    throw new AuthorizationException('Balita bukan milik wilayah posyandu Anda.');
                }

                $balitaId = (string) $item['balita_id'];
                $existing = DB::table('balita')->where('balita_id', $balitaId)->first();

                if ($existing !== null && (int) $existing->posyandu_id !== $posyanduId) {
                    throw new AuthorizationException('Balita bukan milik wilayah posyandu Anda.');
                }

                if (DB::table('wali')->where('wali_id', (string) $item['wali_id'])->doesntExist()) {
                    throw ValidationException::withMessages([
                        'balita' => ["Wali {$item['wali_id']} tidak ditemukan."],
                    ]);
                }

                DB::table('balita')->updateOrInsert(
                    ['balita_id' => $balitaId],
                    [
                        'nama' => (string) $item['nama'],
                        'tanggal_lahir' => (string) $item['tanggal_lahir'],
                        'jenis_kelamin' => (string) $item['jenis_kelamin'],
                        'posyandu_id' => $posyanduId,
                        'wali_id' => (string) $item['wali_id'],
                        'punya_kms' => (bool) ($item['punya_kms'] ?? ($existing?->punya_kms ?? true)),
                        'dibuat_pada' => $item['dibuat_pada'] ?? ($existing?->dibuat_pada ?? $nowIso),
                    ]
                );

                $syncedIds[] = $balitaId;
            }

            // 3. PERSETUJUAN WALI
            foreach ($persetujuanItems as $item) {
                $persetujuanId = (string) $item['persetujuan_id'];
                $balita = DB::table('balita')->where('balita_id', (string) $item['balita_id'])->first();

                if ($balita === null) {
                    throw ValidationException::withMessages([
                        'persetujuan' => ["Balita {$item['balita_id']} tidak ditemukan."],
                    ]);
                }

                if ((int) $balita->posyandu_id !== $posyanduId) {
                    throw new AuthorizationException('Persetujuan balita bukan milik wilayah posyandu Anda.');
                }

                if (DB::table('wali')->where('wali_id', (string) $item['wali_id'])->doesntExist()) {
                    throw ValidationException::withMessages([
                        'persetujuan' => ["Wali {$item['wali_id']} tidak ditemukan."],
                    ]);
                }

                $existing = DB::table('persetujuan_wali')->where('persetujuan_id', $persetujuanId)->first();
                if ($existing !== null) {
                    $existingBalita = DB::table('balita')->where('balita_id', $existing->balita_id)->first();
                    if ($existingBalita !== null && (int) $existingBalita->posyandu_id !== $posyanduId) {
                        throw new AuthorizationException('Persetujuan balita bukan milik wilayah posyandu Anda.');
                    }
                }

                DB::table('persetujuan_wali')->updateOrInsert(
                    ['persetujuan_id' => $persetujuanId],
                    [
                        'balita_id' => (string) $item['balita_id'],
                        'wali_id' => (string) $item['wali_id'],
                        'versi_teks' => (string) $item['versi_teks'],
                        'disetujui_pada' => (string) $item['disetujui_pada'],
                        'dicatat_oleh' => $existing?->dicatat_oleh ?? $penggunaId,
                    ]
                );

                $syncedIds[] = $persetujuanId;
            }

            // 4. PENIMBANGAN + REKONSTRUKSI STATUS GIZI DI SERVER
            if ($penimbanganItems !== []) {
                $standarByJk = ['L' => [], 'P' => []];
                foreach (DB::table('standar_antropometri')->orderBy('standar_id')->get() as $row) {
                    $jk = strtoupper((string) $row->jenis_kelamin);
                    $standarByJk[$jk][] = (array) $row;
                }

                usort($penimbanganItems, static function (array $a, array $b): int {
                    $cmp = strcmp((string) $a['tanggal_timbang'], (string) $b['tanggal_timbang']);
                    if ($cmp !== 0) {
                        return $cmp;
                    }

                    return strcmp((string) ($a['dibuat_pada'] ?? ''), (string) ($b['dibuat_pada'] ?? ''));
                });

                foreach ($penimbanganItems as $item) {
                    $penimbanganId = (string) $item['penimbangan_id'];
                    $balita = DB::table('balita')->where('balita_id', (string) $item['balita_id'])->first();

                    if ($balita === null) {
                        throw ValidationException::withMessages([
                            'penimbangan' => ["Balita {$item['balita_id']} tidak ditemukan."],
                        ]);
                    }

                    if ((int) $balita->posyandu_id !== $posyanduId) {
                        throw new AuthorizationException('Penimbangan balita bukan milik wilayah posyandu Anda.');
                    }

                    $existing = DB::table('penimbangan')->where('penimbangan_id', $penimbanganId)->first();
                    if ($existing !== null) {
                        $existingBalita = DB::table('balita')->where('balita_id', $existing->balita_id)->first();
                        if ($existingBalita !== null && (int) $existingBalita->posyandu_id !== $posyanduId) {
                            throw new AuthorizationException('Penimbangan balita bukan milik wilayah posyandu Anda.');
                        }
                    }

                    $computedUmur = $this->antropometri->hitungUmurBulan(
                        (string) $balita->tanggal_lahir,
                        (string) $item['tanggal_timbang']
                    );
                    $umurBulan = $computedUmur ?? (int) ($item['umur_bulan'] ?? 0);

                    DB::table('penimbangan')->updateOrInsert(
                        ['penimbangan_id' => $penimbanganId],
                        [
                            'balita_id' => (string) $item['balita_id'],
                            'tanggal_timbang' => (string) $item['tanggal_timbang'],
                            'berat_kg' => (float) $item['berat_kg'],
                            'tinggi_cm' => (float) $item['tinggi_cm'],
                            'posisi_ukur' => (string) $item['posisi_ukur'],
                            'umur_bulan' => $umurBulan,
                            'dicatat_oleh' => $existing?->dicatat_oleh ?? $penggunaId,
                            'dibuat_pada' => $item['dibuat_pada'] ?? ($existing?->dibuat_pada ?? $nowIso),
                            'diterima_server_pada' => $nowIso,
                        ]
                    );

                    $riwayat = DB::table('penimbangan')
                        ->leftJoin('status_gizi', 'penimbangan.penimbangan_id', '=', 'status_gizi.penimbangan_id')
                        ->where('penimbangan.balita_id', $balita->balita_id)
                        ->where('penimbangan.penimbangan_id', '!=', $penimbanganId)
                        ->select([
                            'penimbangan.tanggal_timbang',
                            'penimbangan.berat_kg',
                            'penimbangan.umur_bulan',
                            'penimbangan.dibuat_pada',
                            'status_gizi.naik_tidak',
                        ])
                        ->get()
                        ->map(static fn (object $row): array => (array) $row)
                        ->all();

                    $jk = strtoupper((string) $balita->jenis_kelamin);
                    $eval = $this->antropometri->evaluasiAntropometri([
                        'berat_kg' => (float) $item['berat_kg'],
                        'tinggi_cm' => (float) $item['tinggi_cm'],
                        'posisi_ukur' => (string) $item['posisi_ukur'],
                        'jenis_kelamin' => $jk,
                        'tanggal_lahir' => (string) $balita->tanggal_lahir,
                        'tanggal_timbang' => (string) $item['tanggal_timbang'],
                        'umur_bulan' => $umurBulan,
                        'riwayat' => $riwayat,
                        'standar_rows' => $standarByJk[$jk] ?? [],
                    ]);

                    DB::table('status_gizi')->updateOrInsert(
                        ['penimbangan_id' => $penimbanganId],
                        [
                            'z_bbu' => $eval['z_bbu'],
                            'z_tbu' => $eval['z_tbu'],
                            'z_bbtb' => $eval['z_bbtb'],
                            'kategori_bbu' => $eval['kategori_bbu'],
                            'kategori_tbu' => $eval['kategori_tbu'],
                            'kategori_bbtb' => $eval['kategori_bbtb'],
                            'naik_tidak' => $eval['naik_tidak'],
                            'dua_t' => (bool) $eval['dua_t'],
                            'bgm' => (bool) $eval['bgm'],
                            'perlu_rujukan' => (bool) $eval['perlu_rujukan'],
                            'alasan_rujukan' => ($eval['alasan_rujukan'] ?? '') !== '' ? $eval['alasan_rujukan'] : null,
                            'versi_standar' => (string) $eval['versi_standar'],
                        ]
                    );

                    $syncedIds[] = $penimbanganId;
                }
            }

            // 5. RUJUKAN
            foreach ($rujukanItems as $item) {
                $rujukanId = (string) $item['rujukan_id'];
                $balita = DB::table('balita')->where('balita_id', (string) $item['balita_id'])->first();

                if ($balita === null) {
                    throw ValidationException::withMessages([
                        'rujukan' => ["Balita {$item['balita_id']} tidak ditemukan."],
                    ]);
                }

                if ((int) $balita->posyandu_id !== $posyanduId) {
                    throw new AuthorizationException('Rujukan balita bukan milik wilayah posyandu Anda.');
                }

                $penimbangan = DB::table('penimbangan')
                    ->where('penimbangan_id', (string) $item['penimbangan_id'])
                    ->first();

                if ($penimbangan === null || $penimbangan->balita_id !== $item['balita_id']) {
                    throw ValidationException::withMessages([
                        'rujukan' => ["Penimbangan {$item['penimbangan_id']} tidak valid untuk balita tersebut."],
                    ]);
                }

                $existing = DB::table('rujukan')->where('rujukan_id', $rujukanId)->first();
                if ($existing !== null) {
                    $existingBalita = DB::table('balita')->where('balita_id', $existing->balita_id)->first();
                    if ($existingBalita !== null && (int) $existingBalita->posyandu_id !== $posyanduId) {
                        throw new AuthorizationException('Rujukan balita bukan milik wilayah posyandu Anda.');
                    }
                }

                $byPenimbangan = DB::table('rujukan')
                    ->where('penimbangan_id', (string) $item['penimbangan_id'])
                    ->where('rujukan_id', '!=', $rujukanId)
                    ->first();

                if ($byPenimbangan !== null) {
                    $conflicts[] = [
                        'entity' => 'rujukan',
                        'id' => $rujukanId,
                        'existing_rujukan_id' => $byPenimbangan->rujukan_id,
                        'reason' => 'DUPLICATE_PENIMBANGAN_RUJUKAN',
                    ];
                    continue;
                }

                $incomingKode = (string) $item['kode_tiket'];
                $kodeCollision = DB::table('rujukan')
                    ->where('kode_tiket', $incomingKode)
                    ->where('rujukan_id', '!=', $rujukanId)
                    ->exists();

                if ($existing !== null && $kodeCollision) {
                    $resolvedKode = (string) $existing->kode_tiket;
                    if ($resolvedKode !== $incomingKode) {
                        $ticketUpdates[] = [
                            'rujukan_id' => $rujukanId,
                            'old_kode_tiket' => $incomingKode,
                            'new_kode_tiket' => $resolvedKode,
                        ];
                    }
                } elseif ($kodeCollision) {
                    $resolvedKode = $this->generateUniqueKodeTiket();
                    $ticketUpdates[] = [
                        'rujukan_id' => $rujukanId,
                        'old_kode_tiket' => $incomingKode,
                        'new_kode_tiket' => $resolvedKode,
                    ];
                } else {
                    $resolvedKode = $existing !== null ? (string) $existing->kode_tiket : $incomingKode;
                }

                $status = $existing === null
                    ? 'diterbitkan'
                    : ($existing->status !== 'diterbitkan' ? $existing->status : ($item['status'] ?? 'diterbitkan'));

                DB::table('rujukan')->updateOrInsert(
                    ['rujukan_id' => $rujukanId],
                    [
                        'kode_tiket' => $resolvedKode,
                        'balita_id' => (string) $item['balita_id'],
                        'penimbangan_id' => (string) $item['penimbangan_id'],
                        'alasan' => (string) $item['alasan'],
                        'status' => $status,
                        'status_kirim' => $item['status_kirim'] ?? ($existing?->status_kirim ?? 'belum'),
                        'dikirim_pada' => $item['dikirim_pada'] ?? ($existing?->dikirim_pada ?? null),
                        'diterbitkan_oleh' => $existing?->diterbitkan_oleh ?? $penggunaId,
                        'diterbitkan_pada' => $item['diterbitkan_pada'] ?? ($existing?->diterbitkan_pada ?? $nowIso),
                        'diterima_server_pada' => $nowIso,
                        'diterima_pada' => $existing?->diterima_pada ?? null,
                        'selesai_pada' => $existing?->selesai_pada ?? null,
                    ]
                );

                $syncedIds[] = $rujukanId;
            }
        });

        return [
            'synced_ids' => array_values(array_unique($syncedIds)),
            'ticket_updates' => $ticketUpdates,
            'conflicts' => $conflicts,
        ];
    }

    private function generateUniqueKodeTiket(): string
    {
        $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        $maxIdx = strlen($alphabet) - 1;

        do {
            $suffix = '';
            for ($i = 0; $i < 6; $i++) {
                $suffix .= $alphabet[random_int(0, $maxIdx)];
            }
            $candidate = "TKT-{$suffix}";
        } while (DB::table('rujukan')->where('kode_tiket', $candidate)->exists());

        return $candidate;
    }
}

<?php

declare(strict_types=1);

namespace App\Modules\Rujukan\Services;

use App\Modules\Audit\Services\AuditLogger;
use App\Modules\Auth\Models\Pengguna;
use App\Services\MockWhatsappService;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class RujukanStateService
{
    public const ALLOWED_TRANSITIONS = [
        'diterbitkan' => ['diterima', 'dibatalkan'],
        'diterima' => ['ditindaklanjuti', 'dibatalkan'],
        'ditindaklanjuti' => ['selesai', 'dibatalkan'],
        'selesai' => [],
        'dibatalkan' => [],
    ];

    public const DELAYED_THRESHOLD_HOURS = 168; // > 7 hari

    private const ALL_STATUSES = [
        'diterbitkan',
        'diterima',
        'ditindaklanjuti',
        'selesai',
        'dibatalkan',
    ];

    public function canTransition(string $fromStatus, string $toStatus): bool
    {
        return in_array($toStatus, self::ALLOWED_TRANSITIONS[$fromStatus] ?? [], true);
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array{items: array<int, array<string, mixed>>, summary: array<string, mixed>}
     */
    public function listForUser(Pengguna $user, array $filters = []): array
    {
        if (! in_array($user->peran, ['kader', 'bidan'], true)) {
            return [
                'items' => [],
                'summary' => [
                    'total' => 0,
                    'tertunda' => 0,
                    'by_status' => array_fill_keys(self::ALL_STATUSES, 0),
                ],
            ];
        }

        $query = DB::table('rujukan as r')
            ->join('balita as b', 'b.balita_id', '=', 'r.balita_id')
            ->join('posyandu as pos', 'pos.posyandu_id', '=', 'b.posyandu_id')
            ->join('penimbangan as p', 'p.penimbangan_id', '=', 'r.penimbangan_id')
            ->select([
                'r.rujukan_id',
                'r.kode_tiket',
                'r.balita_id',
                'r.penimbangan_id',
                'r.alasan',
                'r.status',
                'r.status_kirim',
                'r.dikirim_pada',
                'r.diterbitkan_pada',
                'r.diterima_pada',
                'r.selesai_pada',
                'b.posyandu_id',
                'b.nama as nama_balita',
                'b.jenis_kelamin',
                'pos.nama as posyandu_nama',
                'pos.desa as posyandu_desa',
                'p.umur_bulan',
                'p.berat_kg',
                'p.tinggi_cm',
                'p.posisi_ukur',
                'p.tanggal_timbang',
            ]);

        if ($user->peran === 'kader') {
            $query->where('b.posyandu_id', (int) $user->posyandu_id);
        } else {
            $query->where('pos.bidan_pembina_id', (int) $user->pengguna_id);
        }

        $rows = $query->get()->all();
        $now = CarbonImmutable::now();

        $byStatusAllScope = array_fill_keys(self::ALL_STATUSES, 0);
        $enriched = [];

        foreach ($rows as $row) {
            $publishedAt = $this->parseTimestamp((string) $row->diterbitkan_pada, $now);
            $diffSeconds = max(0, (int) $publishedAt->diffInSeconds($now, false));
            $umurJam = (int) floor($diffSeconds / 3600);
            $umurHari = (int) floor($diffSeconds / 86400);
            $isTertunda = $row->status === 'diterbitkan' && $umurJam > self::DELAYED_THRESHOLD_HOURS;

            if (array_key_exists((string) $row->status, $byStatusAllScope)) {
                $byStatusAllScope[(string) $row->status]++;
            }

            $enriched[] = [
                'row' => $row,
                'timestamp' => $publishedAt->getTimestamp(),
                'umur_jam' => $umurJam,
                'umur_hari' => $umurHari,
                'is_tertunda' => $isTertunda,
                'flag_tertunda' => $isTertunda ? 'REFERRAL_DELAYED_FLAG' : null,
            ];
        }

        // Urutkan tiket terlama (umur terbesar) di paling atas; hindari pengurutan string ISO-8601 lintas offset
        usort($enriched, static function (array $a, array $b): int {
            $cmp = $a['timestamp'] <=> $b['timestamp'];
            if ($cmp !== 0) {
                return $cmp;
            }

            return strcmp((string) $a['row']->rujukan_id, (string) $b['row']->rujukan_id);
        });

        $statusFilter = isset($filters['status']) ? strtolower(trim((string) $filters['status'])) : '';
        $kodeFilter = isset($filters['kode_tiket']) && trim((string) $filters['kode_tiket']) !== ''
            ? strtoupper(trim((string) $filters['kode_tiket']))
            : (isset($filters['q']) ? strtoupper(trim((string) $filters['q'])) : '');
        $tertundaOnly = filter_var(
            $filters['tertunda_only'] ?? $filters['is_tertunda'] ?? false,
            FILTER_VALIDATE_BOOLEAN
        );

        $filtered = array_values(array_filter($enriched, static function (array $entry) use ($statusFilter, $kodeFilter, $tertundaOnly): bool {
            $row = $entry['row'];

            if ($statusFilter !== '' && $statusFilter !== 'semua' && (string) $row->status !== $statusFilter) {
                return false;
            }

            if ($kodeFilter !== '' && ! str_contains(strtoupper((string) $row->kode_tiket), $kodeFilter)) {
                return false;
            }

            if ($tertundaOnly && ! $entry['is_tertunda']) {
                return false;
            }

            return true;
        }));

        $rujukanIds = array_map(static fn (array $e): string => (string) $e['row']->rujukan_id, $filtered);
        $balitaIds = array_values(array_unique(array_map(static fn (array $e): string => (string) $e['row']->balita_id, $filtered)));

        $tindakLanjutByRujukan = $this->loadTindakLanjutMap($rujukanIds);
        $riwayatNtByBalita = $this->loadRiwayatNtMap($balitaIds);

        $items = [];
        $filteredTertundaCount = 0;

        foreach ($filtered as $entry) {
            if ($entry['is_tertunda']) {
                $filteredTertundaCount++;
            }

            $items[] = $this->formatItem(
                $entry['row'],
                $entry['umur_hari'],
                $entry['umur_jam'],
                $entry['is_tertunda'],
                $entry['flag_tertunda'],
                $riwayatNtByBalita[(string) $entry['row']->balita_id] ?? [],
                $tindakLanjutByRujukan[(string) $entry['row']->rujukan_id] ?? []
            );
        }

        return [
            'items' => $items,
            'summary' => [
                'total' => count($items),
                'tertunda' => $filteredTertundaCount,
                'by_status' => $byStatusAllScope,
            ],
        ];
    }

    public function findScopedForBidanCheck(string $rujukanId): ?object
    {
        return DB::table('rujukan as r')
            ->join('balita as b', 'b.balita_id', '=', 'r.balita_id')
            ->join('posyandu as pos', 'pos.posyandu_id', '=', 'b.posyandu_id')
            ->where('r.rujukan_id', $rujukanId)
            ->select([
                'r.*',
                'b.posyandu_id',
                'pos.bidan_pembina_id',
            ])
            ->first();
    }

    /**
     * @return array{ok: bool, status_code: int, code: string, message: string, data: array<string, mixed>|null}
     */
    public function applyFollowUp(Pengguna $bidan, string $rujukanId, string $targetStatus, string $catatan): array
    {
        if ($bidan->peran !== 'bidan') {
            return [
                'ok' => false,
                'status_code' => 403,
                'code' => 'FORBIDDEN_ACCESS',
                'message' => 'Akses ditolak: hanya bidan pembina yang dapat mencatat tindak lanjut rujukan.',
                'data' => null,
            ];
        }

        $scoped = $this->findScopedForBidanCheck($rujukanId);
        if (! $scoped) {
            return [
                'ok' => false,
                'status_code' => 404,
                'code' => 'RESOURCE_NOT_FOUND',
                'message' => 'Tiket rujukan tidak ditemukan.',
                'data' => null,
            ];
        }

        if ($scoped->bidan_pembina_id === null || (int) $scoped->bidan_pembina_id !== (int) $bidan->pengguna_id) {
            return [
                'ok' => false,
                'status_code' => 403,
                'code' => 'FORBIDDEN_ACCESS',
                'message' => 'Akses ditolak: tiket rujukan ini bukan berasal dari posyandu binaan Anda.',
                'data' => null,
            ];
        }

        $cleanCatatan = trim($catatan);
        $nowIso = CarbonImmutable::now()->toIso8601String();

        $txResult = DB::transaction(function () use ($bidan, $rujukanId, $targetStatus, $cleanCatatan, $nowIso): array {
            $rujukan = DB::table('rujukan')
                ->where('rujukan_id', $rujukanId)
                ->lockForUpdate()
                ->first();

            if (! $rujukan) {
                return [
                    'ok' => false,
                    'status_code' => 404,
                    'code' => 'RESOURCE_NOT_FOUND',
                    'message' => 'Tiket rujukan tidak ditemukan.',
                    'data' => null,
                ];
            }

            $oldStatus = (string) $rujukan->status;
            if (! $this->canTransition($oldStatus, $targetStatus)) {
                return [
                    'ok' => false,
                    'status_code' => 409,
                    'code' => 'INVALID_STATUS_TRANSITION',
                    'message' => 'Perubahan status rujukan ditolak karena melanggar urutan alur atau tiket sudah berstatus final.',
                    'data' => null,
                ];
            }

            $updateData = ['status' => $targetStatus];
            if ($targetStatus === 'diterima' && $rujukan->diterima_pada === null) {
                $updateData['diterima_pada'] = $nowIso;
            }
            if ($targetStatus === 'selesai' && $rujukan->selesai_pada === null) {
                $updateData['selesai_pada'] = $nowIso;
            }

            DB::table('rujukan')
                ->where('rujukan_id', $rujukanId)
                ->update($updateData);

            $tindakLanjutId = (string) Str::uuid();
            DB::table('tindak_lanjut')->insert([
                'tindak_lanjut_id' => $tindakLanjutId,
                'rujukan_id' => $rujukanId,
                'dicatat_oleh' => (int) $bidan->pengguna_id,
                'catatan' => $cleanCatatan,
                'status_baru' => $targetStatus,
                'dicatat_pada' => $nowIso,
            ]);

            $audit = AuditLogger::record(
                penggunaId: (int) $bidan->pengguna_id,
                jenisAksi: 'ubah_status_rujukan',
                jenisObjek: 'Rujukan',
                objekId: $rujukanId,
                detail: "Tiket {$rujukan->kode_tiket}: status diubah dari {$oldStatus} menjadi {$targetStatus}.",
                waktu: $nowIso
            );

            return [
                'ok' => true,
                'status_code' => 200,
                'code' => 'FOLLOWUP_SAVED',
                'message' => 'Tindak lanjut dan pembaruan status rujukan berhasil disimpan.',
                'data' => [
                    'tindak_lanjut_id' => $tindakLanjutId,
                    'rujukan_id' => $rujukanId,
                    'dicatat_oleh' => (int) $bidan->pengguna_id,
                    'dicatat_oleh_nama' => $bidan->nama,
                    'catatan' => $cleanCatatan,
                    'status_baru' => $targetStatus,
                    'dicatat_pada' => $nowIso,
                    'audit_id' => $audit->audit_id,
                ],
            ];
        });

        if (! $txResult['ok']) {
            return $txResult;
        }

        $refreshed = $this->findFormattedItemById($rujukanId);
        $txData = $txResult['data'];
        $auditId = $txData['audit_id'];
        unset($txData['audit_id']);

        return [
            'ok' => true,
            'status_code' => 200,
            'code' => 'FOLLOWUP_SAVED',
            'message' => 'Tindak lanjut dan pembaruan status rujukan berhasil disimpan.',
            'data' => [
                'rujukan' => $refreshed,
                'tindak_lanjut' => $txData,
                'audit_id' => $auditId,
            ],
        ];
    }

    /**
     * @param  array<int, string>  $rujukanIds
     * @return array<string, array<int, array<string, mixed>>>
     */
    private function loadTindakLanjutMap(array $rujukanIds): array
    {
        if ($rujukanIds === []) {
            return [];
        }

        $rows = DB::table('tindak_lanjut as tl')
            ->leftJoin('pengguna as p', 'p.pengguna_id', '=', 'tl.dicatat_oleh')
            ->whereIn('tl.rujukan_id', $rujukanIds)
            ->orderBy('tl.dicatat_pada')
            ->orderBy('tl.tindak_lanjut_id')
            ->get([
                'tl.tindak_lanjut_id',
                'tl.rujukan_id',
                'tl.dicatat_oleh',
                'p.nama as dicatat_oleh_nama',
                'tl.catatan',
                'tl.status_baru',
                'tl.dicatat_pada',
            ]);

        $map = [];
        foreach ($rows as $row) {
            $map[(string) $row->rujukan_id][] = [
                'tindak_lanjut_id' => (string) $row->tindak_lanjut_id,
                'dicatat_oleh' => (int) $row->dicatat_oleh,
                'dicatat_oleh_nama' => $row->dicatat_oleh_nama,
                'catatan' => (string) $row->catatan,
                'status_baru' => (string) $row->status_baru,
                'dicatat_pada' => (string) $row->dicatat_pada,
            ];
        }

        return $map;
    }

    /**
     * @param  array<int, string>  $balitaIds
     * @return array<string, array<int, string>>
     */
    private function loadRiwayatNtMap(array $balitaIds): array
    {
        if ($balitaIds === []) {
            return [];
        }

        $rows = DB::table('penimbangan as p')
            ->join('status_gizi as sg', 'sg.penimbangan_id', '=', 'p.penimbangan_id')
            ->whereIn('p.balita_id', $balitaIds)
            ->orderByDesc('p.tanggal_timbang')
            ->orderByDesc('p.dibuat_pada')
            ->get([
                'p.balita_id',
                'sg.naik_tidak',
            ]);

        $map = [];
        foreach ($rows as $row) {
            $bid = (string) $row->balita_id;
            if (count($map[$bid] ?? []) >= 3) {
                continue;
            }
            $statusNt = strtoupper(trim((string) ($row->naik_tidak ?? '')));
            if (! in_array($statusNt, ['N', 'T', 'BELUM'], true)) {
                $statusNt = 'BELUM';
            }
            $map[$bid][] = $statusNt;
        }

        return $map;
    }

    /**
     * @return array<string, mixed>|null
     */
    private function findFormattedItemById(string $rujukanId): ?array
    {
        $row = DB::table('rujukan as r')
            ->join('balita as b', 'b.balita_id', '=', 'r.balita_id')
            ->join('posyandu as pos', 'pos.posyandu_id', '=', 'b.posyandu_id')
            ->join('penimbangan as p', 'p.penimbangan_id', '=', 'r.penimbangan_id')
            ->where('r.rujukan_id', $rujukanId)
            ->select([
                'r.rujukan_id',
                'r.kode_tiket',
                'r.balita_id',
                'r.penimbangan_id',
                'r.alasan',
                'r.status',
                'r.status_kirim',
                'r.dikirim_pada',
                'r.diterbitkan_pada',
                'r.diterima_pada',
                'r.selesai_pada',
                'b.posyandu_id',
                'b.nama as nama_balita',
                'b.jenis_kelamin',
                'pos.nama as posyandu_nama',
                'pos.desa as posyandu_desa',
                'p.umur_bulan',
                'p.berat_kg',
                'p.tinggi_cm',
                'p.posisi_ukur',
                'p.tanggal_timbang',
            ])
            ->first();

        if (! $row) {
            return null;
        }

        $now = CarbonImmutable::now();
        $publishedAt = $this->parseTimestamp((string) $row->diterbitkan_pada, $now);
        $diffSeconds = max(0, (int) $publishedAt->diffInSeconds($now, false));
        $umurJam = (int) floor($diffSeconds / 3600);
        $umurHari = (int) floor($diffSeconds / 86400);
        $isTertunda = $row->status === 'diterbitkan' && $umurJam > self::DELAYED_THRESHOLD_HOURS;
        $flagTertunda = $isTertunda ? 'REFERRAL_DELAYED_FLAG' : null;

        $tindakLanjutMap = $this->loadTindakLanjutMap([$rujukanId]);
        $riwayatNtMap = $this->loadRiwayatNtMap([(string) $row->balita_id]);

        return $this->formatItem(
            $row,
            $umurHari,
            $umurJam,
            $isTertunda,
            $flagTertunda,
            $riwayatNtMap[(string) $row->balita_id] ?? [],
            $tindakLanjutMap[$rujukanId] ?? []
        );
    }

    /**
     * @param  array<int, string>  $riwayatNt
     * @param  array<int, array<string, mixed>>  $tindakLanjut
     * @return array<string, mixed>
     */
    private function formatItem(
        object $row,
        int $umurHari,
        int $umurJam,
        bool $isTertunda,
        ?string $flagTertunda,
        array $riwayatNt,
        array $tindakLanjut
    ): array {
        return [
            'rujukan_id' => (string) $row->rujukan_id,
            'kode_tiket' => (string) $row->kode_tiket,
            'balita_id' => (string) $row->balita_id,
            'penimbangan_id' => (string) $row->penimbangan_id,
            'posyandu_id' => (int) $row->posyandu_id,
            'posyandu_nama' => (string) $row->posyandu_nama,
            'posyandu_desa' => (string) $row->posyandu_desa,
            'inisial_balita' => MockWhatsappService::inisialNama((string) $row->nama_balita),
            'jenis_kelamin' => strtoupper((string) $row->jenis_kelamin),
            'umur_bulan' => (int) $row->umur_bulan,
            'berat_kg' => (float) $row->berat_kg,
            'tinggi_cm' => (float) $row->tinggi_cm,
            'posisi_ukur' => (string) $row->posisi_ukur,
            'tanggal_timbang' => (string) $row->tanggal_timbang,
            'riwayat_nt' => $riwayatNt,
            'alasan' => (string) $row->alasan,
            'status' => (string) $row->status,
            'status_kirim' => $row->status_kirim,
            'dikirim_pada' => $row->dikirim_pada,
            'diterbitkan_pada' => (string) $row->diterbitkan_pada,
            'diterima_pada' => $row->diterima_pada,
            'selesai_pada' => $row->selesai_pada,
            'umur_hari' => $umurHari,
            'umur_jam' => $umurJam,
            'is_tertunda' => $isTertunda,
            'flag_tertunda' => $flagTertunda,
            'allowed_next_statuses' => self::ALLOWED_TRANSITIONS[(string) $row->status] ?? [],
            'tindak_lanjut' => $tindakLanjut,
        ];
    }

    private function parseTimestamp(string $value, CarbonImmutable $fallback): CarbonImmutable
    {
        try {
            return CarbonImmutable::parse($value);
        } catch (\Throwable) {
            return $fallback;
        }
    }
}

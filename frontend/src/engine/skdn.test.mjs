import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildSkdnExportRows,
  buildSkdnFilename,
  evaluasiPengingatSkdn,
  hitungRekapSkdn,
} from './skdn.js';

test('hitungRekapSkdn menghitung S, K, D, N, D/S, dan N/D akurat serta mengabaikan usia > 60 bulan', () => {
  const balitaList = [
    // 1: 12 bln, punya KMS, ditimbang 2x di 2026-12 (terakhir N)
    { balita_id: 'b-1', posyandu_id: 1, nama: 'Anak Satu', tanggal_lahir: '2025-12-10', punya_kms: true },
    // 2: 24 bln, punya KMS, ditimbang 1x di 2026-12 (T)
    { balita_id: 'b-2', posyandu_id: 1, nama: 'Anak Dua', tanggal_lahir: '2024-12-01', punya_kms: true },
    // 3: 36 bln, tidak punya KMS, ditimbang 1x di 2026-12 (N)
    { balita_id: 'b-3', posyandu_id: 1, nama: 'Anak Tiga', tanggal_lahir: '2023-12-05', punya_kms: false },
    // 4: 18 bln, punya KMS, tidak ditimbang di 2026-12 (hanya bulan sebelumnya)
    { balita_id: 'b-4', posyandu_id: 1, nama: 'Anak Empat', tanggal_lahir: '2025-06-01', punya_kms: true },
    // 5: 65 bln -> di luar S (> 60 bln)
    { balita_id: 'b-5', posyandu_id: 1, nama: 'Anak Enam Lima', tanggal_lahir: '2021-07-01', punya_kms: true },
    // 6: Posyandu lain (id=2) -> tidak ikut posyandu 1
    { balita_id: 'b-6', posyandu_id: 2, nama: 'Anak Posyandu Dua', tanggal_lahir: '2025-01-01', punya_kms: true },
  ];

  const penimbanganList = [
    { penimbangan_id: 'p-1a', balita_id: 'b-1', tanggal_timbang: '2026-12-05', dibuat_pada: '2026-12-05T08:00:00Z' },
    { penimbangan_id: 'p-1b', balita_id: 'b-1', tanggal_timbang: '2026-12-20', dibuat_pada: '2026-12-20T08:00:00Z' },
    { penimbangan_id: 'p-2', balita_id: 'b-2', tanggal_timbang: '2026-12-12', dibuat_pada: '2026-12-12T08:00:00Z' },
    { penimbangan_id: 'p-3', balita_id: 'b-3', tanggal_timbang: '2026-12-14', dibuat_pada: '2026-12-14T08:00:00Z' },
    { penimbangan_id: 'p-4', balita_id: 'b-4', tanggal_timbang: '2026-11-10', dibuat_pada: '2026-11-10T08:00:00Z' },
    { penimbangan_id: 'p-5', balita_id: 'b-5', tanggal_timbang: '2026-12-15', dibuat_pada: '2026-12-15T08:00:00Z' },
  ];

  const statusGiziList = [
    { penimbangan_id: 'p-1a', naik_tidak: 'T' },
    { penimbangan_id: 'p-1b', naik_tidak: 'N' },
    { penimbangan_id: 'p-2', naik_tidak: 'T' },
    { penimbangan_id: 'p-3', naik_tidak: 'N' },
    { penimbangan_id: 'p-4', naik_tidak: 'N' },
    { penimbangan_id: 'p-5', naik_tidak: 'N' },
  ];

  const res = hitungRekapSkdn({
    balitaList,
    penimbanganList,
    statusGiziList,
    posyanduId: 1,
    periode: '2026-12',
  });

  assert.equal(res.s, 4);
  assert.equal(res.k, 3);
  assert.equal(res.d, 3);
  assert.equal(res.n, 2);
  assert.equal(res.ds_persen, 75.0);
  assert.equal(res.nd_persen, 66.7);
});

test('hitungRekapSkdn mencegah division by zero saat S = 0 dan D = 0', () => {
  const empty = hitungRekapSkdn({
    balitaList: [],
    penimbanganList: [],
    statusGiziList: [],
    posyanduId: 1,
    periode: '2026-12',
  });
  assert.equal(empty.s, 0);
  assert.equal(empty.d, 0);
  assert.equal(empty.ds_persen, 0.0);
  assert.equal(empty.nd_persen, 0.0);
});

test('evaluasiPengingatSkdn aktif mulai tanggal 20 dan hilang setelah ekspor', () => {
  const before20 = evaluasiPengingatSkdn({
    today: new Date(2026, 11, 19),
    periode: '2026-12',
    sudahDiekspor: false,
  });
  assert.equal(before20, null);

  const on20 = evaluasiPengingatSkdn({
    today: new Date(2026, 11, 20),
    periode: '2026-12',
    sudahDiekspor: false,
  });
  assert.equal(on20.meta.code, 'SKDN_DEADLINE_REMINDER');
  assert.equal(on20.meta.level, 'warning');
  assert.equal(on20.data.sisa_hari, 5);

  const exported = evaluasiPengingatSkdn({
    today: new Date(2026, 11, 24),
    periode: '2026-12',
    sudahDiekspor: true,
  });
  assert.equal(exported, null);
});

test('buildSkdnFilename dan buildSkdnExportRows hanya memuat angka agregat bebas NIK dan nama balita', () => {
  assert.equal(
    buildSkdnFilename('Posyandu Melati 01', '2026-12', 'pdf'),
    'Rekap_SKDN_Posyandu_Melati_01_2026-12.pdf',
  );
  assert.equal(
    buildSkdnFilename('Posyandu Melati 01', '2026-12', 'xlsx'),
    'Rekap_SKDN_Posyandu_Melati_01_2026-12.xlsx',
  );

  const rows = buildSkdnExportRows({
    ringkasan: { s: 14, k: 12, d: 10, n: 6, ds_persen: 71.4, nd_persen: 60.0 },
    posyanduNama: 'Posyandu Melati 01',
    periode: '2026-12',
  });
  assert.deepEqual(Object.keys(rows[0]).sort(), [
    'd',
    'ds_persen',
    'k',
    'n',
    'nd_persen',
    'periode',
    'posyandu',
    's',
  ]);
});

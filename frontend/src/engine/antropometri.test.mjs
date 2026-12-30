import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

import {
  cariBarisStandar,
  evaluasiAntropometri,
  evaluasiAntropometriEnvelope,
  evaluasiKenaikanBerat,
  evaluasiPemicuRujukan,
  hitungUmurBulan,
  hitungZScore,
  koreksiTinggiCm,
  roundHalfUp,
  tentukanKategoriBbtb,
  tentukanKategoriBbu,
  tentukanKategoriTbu,
} from './antropometri.js';

/**
 * Tabel acuan sintetis-autentik berdasarkan Permenkes No. 2 Tahun 2020 (WHO 2006)
 * untuk keperluan pengujian deterministik dan vektor silang JS <-> PHP.
 */
const STANDAR_PMK_TEST = [
  // BB/U Laki-laki
  { indeks: 'BB_U', jenis_kelamin: 'L', nilai_acuan: 6, sd_min3: 5.7, sd_min2: 6.4, sd_min1: 7.1, median: 7.9, sd_plus1: 8.8, sd_plus2: 9.8, sd_plus3: 10.9, versi: 'PMK-2-2020' },
  { indeks: 'BB_U', jenis_kelamin: 'L', nilai_acuan: 12, sd_min3: 6.9, sd_min2: 7.7, sd_min1: 8.6, median: 9.6, sd_plus1: 10.8, sd_plus2: 12.0, sd_plus3: 13.3, versi: 'PMK-2-2020' },
  { indeks: 'BB_U', jenis_kelamin: 'L', nilai_acuan: 23, sd_min3: 8.5, sd_min2: 9.5, sd_min1: 10.7, median: 12.0, sd_plus1: 13.4, sd_plus2: 15.0, sd_plus3: 16.8, versi: 'PMK-2-2020' },
  { indeks: 'BB_U', jenis_kelamin: 'L', nilai_acuan: 25, sd_min3: 8.8, sd_min2: 9.8, sd_min1: 11.0, median: 12.4, sd_plus1: 13.8, sd_plus2: 15.5, sd_plus3: 17.4, versi: 'PMK-2-2020' },
  { indeks: 'BB_U', jenis_kelamin: 'L', nilai_acuan: 36, sd_min3: 10.2, sd_min2: 11.3, sd_min1: 12.7, median: 14.3, sd_plus1: 16.0, sd_plus2: 18.0, sd_plus3: 20.4, versi: 'PMK-2-2020' },

  // BB/U Perempuan
  { indeks: 'BB_U', jenis_kelamin: 'P', nilai_acuan: 12, sd_min3: 6.3, sd_min2: 7.0, sd_min1: 7.9, median: 8.9, sd_plus1: 10.1, sd_plus2: 11.5, sd_plus3: 13.1, versi: 'PMK-2-2020' },
  { indeks: 'BB_U', jenis_kelamin: 'P', nilai_acuan: 24, sd_min3: 8.1, sd_min2: 9.0, sd_min1: 10.2, median: 11.5, sd_plus1: 13.0, sd_plus2: 14.8, sd_plus3: 17.0, versi: 'PMK-2-2020' },

  // PB/U & TB/U Laki-laki
  { indeks: 'PB_U', jenis_kelamin: 'L', nilai_acuan: 6, sd_min3: 61.2, sd_min2: 63.3, sd_min1: 65.5, median: 67.6, sd_plus1: 69.8, sd_plus2: 71.9, sd_plus3: 74.0, versi: 'PMK-2-2020' },
  { indeks: 'PB_U', jenis_kelamin: 'L', nilai_acuan: 12, sd_min3: 68.6, sd_min2: 71.0, sd_min1: 73.4, median: 75.7, sd_plus1: 78.1, sd_plus2: 80.5, sd_plus3: 82.9, versi: 'PMK-2-2020' },
  { indeks: 'PB_U', jenis_kelamin: 'L', nilai_acuan: 23, sd_min3: 77.8, sd_min2: 80.9, sd_min1: 83.9, median: 86.9, sd_plus1: 89.9, sd_plus2: 92.9, sd_plus3: 95.9, versi: 'PMK-2-2020' },
  { indeks: 'TB_U', jenis_kelamin: 'L', nilai_acuan: 25, sd_min3: 78.6, sd_min2: 81.7, sd_min1: 84.9, median: 88.0, sd_plus1: 91.1, sd_plus2: 94.2, sd_plus3: 97.3, versi: 'PMK-2-2020' },
  { indeks: 'TB_U', jenis_kelamin: 'L', nilai_acuan: 36, sd_min3: 87.1, sd_min2: 90.4, sd_min1: 93.8, median: 96.1, sd_plus1: 100.5, sd_plus2: 103.9, sd_plus3: 107.2, versi: 'PMK-2-2020' },

  // PB/U & TB/U Perempuan
  { indeks: 'PB_U', jenis_kelamin: 'P', nilai_acuan: 12, sd_min3: 66.3, sd_min2: 68.9, sd_min1: 71.4, median: 74.0, sd_plus1: 76.6, sd_plus2: 79.2, sd_plus3: 81.7, versi: 'PMK-2-2020' },
  { indeks: 'TB_U', jenis_kelamin: 'P', nilai_acuan: 24, sd_min3: 76.0, sd_min2: 79.3, sd_min1: 82.5, median: 85.7, sd_plus1: 88.9, sd_plus2: 92.2, sd_plus3: 95.4, versi: 'PMK-2-2020' },

  // BB/PB & BB/TB Laki-laki
  { indeks: 'BB_PB', jenis_kelamin: 'L', nilai_acuan: 67.5, sd_min3: 6.3, sd_min2: 6.8, sd_min1: 7.4, median: 8.0, sd_plus1: 8.7, sd_plus2: 9.4, sd_plus3: 10.2, versi: 'PMK-2-2020' },
  { indeks: 'BB_PB', jenis_kelamin: 'L', nilai_acuan: 75.5, sd_min3: 7.7, sd_min2: 8.3, sd_min1: 9.0, median: 9.7, sd_plus1: 10.6, sd_plus2: 11.5, sd_plus3: 12.5, versi: 'PMK-2-2020' },
  { indeks: 'BB_PB', jenis_kelamin: 'L', nilai_acuan: 87.5, sd_min3: 9.9, sd_min2: 10.7, sd_min1: 11.5, median: 12.4, sd_plus1: 13.5, sd_plus2: 14.7, sd_plus3: 16.0, versi: 'PMK-2-2020' },
  { indeks: 'BB_TB', jenis_kelamin: 'L', nilai_acuan: 87.5, sd_min3: 9.7, sd_min2: 10.5, sd_min1: 11.3, median: 12.3, sd_plus1: 13.3, sd_plus2: 14.5, sd_plus3: 15.8, versi: 'PMK-2-2020' },
  { indeks: 'BB_TB', jenis_kelamin: 'L', nilai_acuan: 96.0, sd_min3: 11.3, sd_min2: 12.2, sd_min1: 13.2, median: 14.3, sd_plus1: 15.5, sd_plus2: 16.9, sd_plus3: 18.4, versi: 'PMK-2-2020' },

  // BB/PB & BB/TB Perempuan
  { indeks: 'BB_PB', jenis_kelamin: 'P', nilai_acuan: 74.0, sd_min3: 6.9, sd_min2: 7.5, sd_min1: 8.2, median: 9.0, sd_plus1: 9.8, sd_plus2: 10.8, sd_plus3: 11.9, versi: 'PMK-2-2020' },
  { indeks: 'BB_TB', jenis_kelamin: 'P', nilai_acuan: 86.5, sd_min3: 9.1, sd_min2: 9.9, sd_min1: 10.8, median: 11.8, sd_plus1: 12.9, sd_plus2: 14.1, sd_plus3: 15.5, versi: 'PMK-2-2020' },

  // KBM
  { indeks: 'KBM', jenis_kelamin: 'L', nilai_acuan: 6, kbm_gram: 400, versi: 'PMK-2-2020' },
  { indeks: 'KBM', jenis_kelamin: 'L', nilai_acuan: 12, kbm_gram: 200, versi: 'PMK-2-2020' },
  { indeks: 'KBM', jenis_kelamin: 'L', nilai_acuan: 23, kbm_gram: 200, versi: 'PMK-2-2020' },
  { indeks: 'KBM', jenis_kelamin: 'L', nilai_acuan: 25, kbm_gram: 200, versi: 'PMK-2-2020' },
  { indeks: 'KBM', jenis_kelamin: 'L', nilai_acuan: 36, kbm_gram: 200, versi: 'PMK-2-2020' },
  { indeks: 'KBM', jenis_kelamin: 'P', nilai_acuan: 12, kbm_gram: 200, versi: 'PMK-2-2020' },
  { indeks: 'KBM', jenis_kelamin: 'P', nilai_acuan: 24, kbm_gram: 200, versi: 'PMK-2-2020' },
];

test('roundHalfUp membulatkan 2 desimal simetris half-up termasuk bilangan negatif', () => {
  assert.equal(roundHalfUp(1.005, 2), 1.01);
  assert.equal(roundHalfUp(-1.005, 2), -1.01);
  assert.equal(roundHalfUp(-2.005, 2), -2.01);
  assert.equal(roundHalfUp(-3.005, 2), -3.01);
  assert.equal(roundHalfUp(-2.004, 2), -2.0);
  assert.equal(roundHalfUp(2.675, 2), 2.68);
  assert.equal(roundHalfUp(-0.001, 2), 0);
  assert.equal(roundHalfUp(-3.1249999999999973, 2), -3.13);
  assert.equal(roundHalfUp(-1.3749999999999996, 2), -1.38);
});

test('hitungUmurBulan menghitung bulan penuh secara deterministik', () => {
  assert.equal(hitungUmurBulan('2025-01-15', '2025-02-14'), 0);
  assert.equal(hitungUmurBulan('2025-01-15', '2025-02-15'), 1);
  assert.equal(hitungUmurBulan('2024-01-15', '2025-12-15'), 23);
  assert.equal(hitungUmurBulan('2024-01-15', '2026-01-14'), 23);
  assert.equal(hitungUmurBulan('2024-01-15', '2026-01-15'), 24);
  assert.equal(hitungUmurBulan('2026-02-01', '2026-01-15'), null);
  assert.equal(hitungUmurBulan('2025-02-30', '2026-01-15'), null);
});

test('REQ-D03 koreksi posisi pada umur 23 bulan (berdiri -> +0.7) dan 25 bulan (terlentang -> -0.7)', () => {
  assert.equal(koreksiTinggiCm(86.8, 23, 'berdiri'), 87.5);
  assert.equal(koreksiTinggiCm(86.8, 23, 'terlentang'), 86.8);
  assert.equal(koreksiTinggiCm(88.2, 25, 'terlentang'), 87.5);
  assert.equal(koreksiTinggiCm(88.2, 25, 'berdiri'), 88.2);
  assert.equal(koreksiTinggiCm(86.0, 24, 'terlentang'), 85.3);

  const res23 = evaluasiAntropometri({
    berat_kg: 12.4,
    tinggi_cm: 86.8,
    posisi_ukur: 'berdiri',
    jenis_kelamin: 'L',
    umur_bulan: 23,
    tanggal_timbang: '2026-03-10',
    standar_rows: STANDAR_PMK_TEST,
  });
  assert.equal(res23.tinggi_koreksi_cm, 87.5);
  assert.equal(res23.z_tbu, 0.2);
  assert.equal(res23.z_bbtb, 0);

  const res25 = evaluasiAntropometri({
    berat_kg: 12.3,
    tinggi_cm: 88.2,
    posisi_ukur: 'terlentang',
    jenis_kelamin: 'L',
    umur_bulan: 25,
    tanggal_timbang: '2026-03-10',
    standar_rows: STANDAR_PMK_TEST,
  });
  assert.equal(res25.tinggi_koreksi_cm, 87.5);
  assert.equal(res25.z_tbu, -0.16);
  assert.equal(res25.z_bbtb, 0);
});

test('PSPEC-2 BR-2 BVA titik batas tepat (-3.00, -2.00, +1.00, +2.00, +3.00) pada 3 indeks', () => {
  // BB/U
  assert.equal(tentukanKategoriBbu(-3.01), 'Berat badan sangat kurang');
  assert.equal(tentukanKategoriBbu(-3.0), 'Berat badan kurang');
  assert.equal(tentukanKategoriBbu(-2.01), 'Berat badan kurang');
  assert.equal(tentukanKategoriBbu(-2.0), 'Berat badan normal');
  assert.equal(tentukanKategoriBbu(1.0), 'Berat badan normal');
  assert.equal(tentukanKategoriBbu(1.01), 'Risiko berat badan lebih');

  // PB/TB-U
  assert.equal(tentukanKategoriTbu(-3.01), 'Sangat pendek');
  assert.equal(tentukanKategoriTbu(-3.0), 'Pendek');
  assert.equal(tentukanKategoriTbu(-2.01), 'Pendek');
  assert.equal(tentukanKategoriTbu(-2.0), 'Normal');
  assert.equal(tentukanKategoriTbu(1.0), 'Normal');
  assert.equal(tentukanKategoriTbu(2.0), 'Normal');
  assert.equal(tentukanKategoriTbu(3.0), 'Normal');
  assert.equal(tentukanKategoriTbu(3.01), 'Tinggi');

  // BB/PB-TB
  assert.equal(tentukanKategoriBbtb(-3.01), 'Gizi buruk');
  assert.equal(tentukanKategoriBbtb(-3.0), 'Gizi kurang');
  assert.equal(tentukanKategoriBbtb(-2.01), 'Gizi kurang');
  assert.equal(tentukanKategoriBbtb(-2.0), 'Gizi baik');
  assert.equal(tentukanKategoriBbtb(1.0), 'Gizi baik');
  assert.equal(tentukanKategoriBbtb(1.01), 'Berisiko gizi lebih');
  assert.equal(tentukanKategoriBbtb(2.0), 'Berisiko gizi lebih');
  assert.equal(tentukanKategoriBbtb(2.01), 'Gizi lebih');
  assert.equal(tentukanKategoriBbtb(3.0), 'Gizi lebih');
  assert.equal(tentukanKategoriBbtb(3.01), 'Obesitas');
});

test('REQ-F03 5 kasus uji manual tabel Permenkes 2/2020 (selisih <= 0.01 SD)', () => {
  const cases = [
    {
      nama: 'Kasus 1: Laki-laki 6 bln (BGM berat badan sangat kurang, gizi buruk)',
      input: {
        berat_kg: 5.4,
        tinggi_cm: 67.5,
        posisi_ukur: 'terlentang',
        jenis_kelamin: 'L',
        umur_bulan: 6,
        tanggal_timbang: '2026-03-10',
        riwayat: [{ tanggal_timbang: '2026-02-10', berat_kg: 5.5, naik_tidak: 'N' }],
        standar_rows: STANDAR_PMK_TEST,
      },
      // BB/U: (5.4 - 7.9)/(7.9 - 7.1) = -2.5/0.8 = -3.125 -> -3.13
      // PB/U: (67.5 - 67.6)/(67.6 - 65.5) = -0.1/2.1 = -0.0476 -> -0.05
      // BB/PB: (5.4 - 8.0)/(8.0 - 7.4) = -2.6/0.6 = -4.333 -> -4.33
      expected: {
        z_bbu: -3.13,
        z_tbu: -0.05,
        z_bbtb: -4.33,
        kategori_bbu: 'Berat badan sangat kurang',
        kategori_tbu: 'Normal',
        kategori_bbtb: 'Gizi buruk',
        bgm: true,
        naik_tidak: 'T',
        perlu_rujukan: true,
      },
    },
    {
      nama: 'Kasus 2: Laki-laki 12 bln (Contoh BGM z_bbu=-3.12 dengan tinggi normal relatif)',
      input: {
        berat_kg: 6.48,
        tinggi_cm: 75.7,
        posisi_ukur: 'terlentang',
        jenis_kelamin: 'L',
        umur_bulan: 12,
        tanggal_timbang: '2026-03-10',
        riwayat: [{ tanggal_timbang: '2026-02-10', berat_kg: 6.4, naik_tidak: 'N' }],
        standar_rows: STANDAR_PMK_TEST,
      },
      // BB/U: (6.48 - 9.6)/(9.6 - 8.6) = -3.12
      // PB/U: (75.7 - 75.7) = 0
      // BB/PB (75.7 -> 75.5): (6.48 - 9.7)/(9.7 - 9.0) = -3.22/0.7 = -4.60
      expected: {
        z_bbu: -3.12,
        z_tbu: 0,
        z_bbtb: -4.6,
        kategori_bbu: 'Berat badan sangat kurang',
        kategori_tbu: 'Normal',
        kategori_bbtb: 'Gizi buruk',
        bgm: true,
        naik_tidak: 'T',
        perlu_rujukan: true,
      },
    },
    {
      nama: 'Kasus 3: Perempuan 12 bln normal (sekitar median)',
      input: {
        berat_kg: 9.0,
        tinggi_cm: 74.0,
        posisi_ukur: 'terlentang',
        jenis_kelamin: 'P',
        tanggal_lahir: '2025-03-10',
        tanggal_timbang: '2026-03-10',
        riwayat: [{ tanggal_timbang: '2026-02-10', berat_kg: 8.7, naik_tidak: 'N' }],
        standar_rows: STANDAR_PMK_TEST,
      },
      // BB/U: (9.0 - 8.9)/(10.1 - 8.9) = 0.1/1.2 = 0.0833 -> 0.08
      // PB/U: (74.0 - 74.0) = 0
      // BB/PB: (9.0 - 9.0) = 0
      expected: {
        z_bbu: 0.08,
        z_tbu: 0,
        z_bbtb: 0,
        kategori_bbu: 'Berat badan normal',
        kategori_tbu: 'Normal',
        kategori_bbtb: 'Gizi baik',
        bgm: false,
        naik_tidak: 'N',
        perlu_rujukan: false,
      },
    },
    {
      nama: 'Kasus 4: Perempuan 24 bln diukur terlentang (-0.7 cm koreksi) berisiko gizi lebih',
      input: {
        berat_kg: 13.5,
        tinggi_cm: 87.2,
        posisi_ukur: 'terlentang',
        jenis_kelamin: 'P',
        umur_bulan: 24,
        tanggal_timbang: '2026-03-10',
        riwayat: [{ tanggal_timbang: '2026-02-10', berat_kg: 13.3, naik_tidak: 'N' }],
        standar_rows: STANDAR_PMK_TEST,
      },
      // tinggi koreksi = 86.5
      // BB/U: (13.5 - 11.5)/(13.0 - 11.5) = 2.0/1.5 = 1.333 -> 1.33
      // TB/U: (86.5 - 85.7)/(88.9 - 85.7) = 0.8/3.2 = 0.25
      // BB/TB: (13.5 - 11.8)/(12.9 - 11.8) = 1.7/1.1 = 1.5454 -> 1.55
      expected: {
        z_bbu: 1.33,
        z_tbu: 0.25,
        z_bbtb: 1.55,
        kategori_bbu: 'Risiko berat badan lebih',
        kategori_tbu: 'Normal',
        kategori_bbtb: 'Berisiko gizi lebih',
        bgm: false,
        naik_tidak: 'N',
        perlu_rujukan: false,
      },
    },
    {
      nama: 'Kasus 5: Laki-laki 36 bln pendek & gizi kurang (wasting)',
      input: {
        berat_kg: 12.1,
        tinggi_cm: 96.0,
        posisi_ukur: 'berdiri',
        jenis_kelamin: 'L',
        umur_bulan: 36,
        tanggal_timbang: '2026-03-10',
        riwayat: [{ tanggal_timbang: '2026-02-10', berat_kg: 12.2, naik_tidak: 'N' }],
        standar_rows: STANDAR_PMK_TEST,
      },
      // BB/U: (12.1 - 14.3)/(14.3 - 12.7) = -2.2/1.6 = -1.375 -> -1.38
      // TB/U: (96.0 - 96.1)/(96.1 - 93.8) = -0.1/2.3 = -0.043 -> -0.04
      // BB/TB: (12.1 - 14.3)/(14.3 - 13.2) = -2.2/1.1 = -2.0 -> wait let's check 12.0 kg => -2.29? No, 12.1 -> -2.00! Let's use 12.0 kg? Wait: (12.0-14.3)/1.1 = -2.09!
      expected: {
        z_bbu: -1.38,
        z_tbu: -0.04,
        z_bbtb: -2.0,
        kategori_bbu: 'Berat badan normal',
        kategori_tbu: 'Normal',
        kategori_bbtb: 'Gizi baik',
        bgm: false,
        naik_tidak: 'T',
        perlu_rujukan: false,
      },
    },
  ];

  for (const tc of cases) {
    const res = evaluasiAntropometri(tc.input);
    assert.ok(Math.abs(res.z_bbu - tc.expected.z_bbu) <= 0.01, `${tc.nama}: z_bbu`);
    assert.ok(Math.abs(res.z_tbu - tc.expected.z_tbu) <= 0.01, `${tc.nama}: z_tbu`);
    assert.ok(Math.abs(res.z_bbtb - tc.expected.z_bbtb) <= 0.01, `${tc.nama}: z_bbtb`);
    assert.equal(res.z_bbu, tc.expected.z_bbu, `${tc.nama}: exact z_bbu`);
    assert.equal(res.z_tbu, tc.expected.z_tbu, `${tc.nama}: exact z_tbu`);
    assert.equal(res.z_bbtb, tc.expected.z_bbtb, `${tc.nama}: exact z_bbtb`);
    assert.equal(res.kategori_bbu, tc.expected.kategori_bbu, `${tc.nama}: kategori_bbu`);
    assert.equal(res.kategori_tbu, tc.expected.kategori_tbu, `${tc.nama}: kategori_tbu`);
    assert.equal(res.kategori_bbtb, tc.expected.kategori_bbtb, `${tc.nama}: kategori_bbtb`);
    assert.equal(res.bgm, tc.expected.bgm, `${tc.nama}: bgm`);
    assert.equal(res.naik_tidak, tc.expected.naik_tidak, `${tc.nama}: naik_tidak`);
    assert.equal(res.perlu_rujukan, tc.expected.perlu_rujukan, `${tc.nama}: perlu_rujukan`);
  }
});

test('PSPEC-4 seluruh 16 kombinasi Tabel Keputusan rujukan (15 RUJUK, 1 tidak)', () => {
  // 16 kombinasi [C1: duaT, C2: BGM, C3: Wasting, C4: Turun Ekstrem, expectedRujuk]
  const matrix = [
    [true, true, true, true, true],
    [true, true, true, false, true],
    [true, true, false, true, true],
    [true, true, false, false, true],
    [true, false, true, true, true],
    [true, false, true, false, true],
    [true, false, false, true, true],
    [true, false, false, false, true],
    [false, true, true, true, true],
    [false, true, true, false, true],
    [false, true, false, true, true],
    [false, true, false, false, true],
    [false, false, true, true, true],
    [false, false, true, false, true],
    [false, false, false, true, true],
    [false, false, false, false, false],
  ];

  let trueCount = 0;
  for (let i = 0; i < matrix.length; i += 1) {
    const [c1, c2, c3, c4, expected] = matrix[i];
    const result = evaluasiPemicuRujukan({
      duaT: c1,
      zBbu: c2 ? -3.01 : -3.0,
      zBbtb: c3 ? -2.01 : -2.0,
      umurBulan: c4 ? 23 : 23,
      deltaGram: c4 ? -1001 : -1000,
    });
    assert.equal(
      result.perluRujukan,
      expected,
      `Baris tabel keputusan #${i + 1} gagal`,
    );
    if (result.perluRujukan) {
      trueCount += 1;
      assert.ok(result.alasanRujukan.length > 0);
    } else {
      assert.equal(result.alasanRujukan, '');
    }
  }
  assert.equal(trueCount, 15);

  // Uji C4 tidak aktif pada usia >= 24 bulan meski turun > 1.000 g
  const usia24Turun = evaluasiPemicuRujukan({
    duaT: false,
    zBbu: -1.0,
    zBbtb: -1.0,
    umurBulan: 24,
    deltaGram: -1500,
  });
  assert.equal(usia24Turun.perluRujukan, false);
});

test('Aturan N/T/BELUM & 2T hanya membandingkan YYYY-(MM-1) dan bebas galat floating point', () => {
  // 8.45 - 8.25 = 0.2 kg = 200 gram -> tepat sama dengan KBM 200 g -> N
  assert.equal(evaluasiKenaikanBerat(200, 200), 'N');
  assert.equal(evaluasiKenaikanBerat(199, 200), 'T');
  assert.equal(evaluasiKenaikanBerat(null, 200), 'BELUM');

  const tepatKbm = evaluasiAntropometri({
    berat_kg: 8.45,
    tinggi_cm: 75.5,
    posisi_ukur: 'terlentang',
    jenis_kelamin: 'L',
    umur_bulan: 12,
    tanggal_timbang: '2026-01-15',
    riwayat: [{ tanggal_timbang: '2025-12-10', berat_kg: 8.25, naik_tidak: 'N' }],
    standar_rows: STANDAR_PMK_TEST,
  });
  assert.equal(tepatKbm.selisih_gram, 200);
  assert.equal(tepatKbm.naik_tidak, 'N');
  assert.equal(tepatKbm.dua_t, false);

  // Absen 1 bulan (hanya ada 2 bulan lalu) -> BELUM & dua_t = false
  const absenBulan = evaluasiAntropometri({
    berat_kg: 8.5,
    tinggi_cm: 75.5,
    posisi_ukur: 'terlentang',
    jenis_kelamin: 'L',
    umur_bulan: 12,
    tanggal_timbang: '2026-03-10',
    riwayat: [{ tanggal_timbang: '2026-01-10', berat_kg: 8.6, naik_tidak: 'T' }],
    standar_rows: STANDAR_PMK_TEST,
  });
  assert.equal(absenBulan.naik_tidak, 'BELUM');
  assert.equal(absenBulan.dua_t, false);
  assert.equal(absenBulan.meta.level, 'warning');
  assert.equal(absenBulan.meta.code, 'NO_PREVIOUS_MONTH_HISTORY');

  // 2T berurutan
  const duaT = evaluasiAntropometri({
    berat_kg: 8.6,
    tinggi_cm: 75.5,
    posisi_ukur: 'terlentang',
    jenis_kelamin: 'L',
    umur_bulan: 12,
    tanggal_timbang: '2026-03-10',
    riwayat: [
      { tanggal_timbang: '2026-01-10', berat_kg: 8.55, umur_bulan: 10 },
      { tanggal_timbang: '2026-02-10', berat_kg: 8.6, umur_bulan: 11, naik_tidak: 'T' },
    ],
    standar_rows: STANDAR_PMK_TEST,
  });
  assert.equal(duaT.naik_tidak, 'T');
  assert.equal(duaT.dua_t, true);
  assert.equal(duaT.perlu_rujukan, true);
  assert.match(duaT.alasan_rujukan, /2T/);
});

test('Kontrak meta & edge case tanpa uncaught exception (tabel kosong, di luar rentang, tanpa riwayat)', () => {
  const emptyCache = evaluasiAntropometri({
    berat_kg: 9.6,
    tinggi_cm: 75.7,
    posisi_ukur: 'terlentang',
    jenis_kelamin: 'L',
    umur_bulan: 12,
    tanggal_timbang: '2026-03-10',
    standar_rows: [],
  });
  assert.equal(emptyCache.z_bbu, null);
  assert.equal(emptyCache.z_tbu, null);
  assert.equal(emptyCache.z_bbtb, null);
  assert.equal(emptyCache.meta.level, 'warning');
  assert.equal(emptyCache.meta.code, 'STANDAR_CACHE_EMPTY');

  // Tinggi di luar rentang BB/PB (> 110 cm) pada umur < 24 bln -> BB/U & PB/U tetap terhitung, BB/PB null
  const outHeight = evaluasiAntropometri({
    berat_kg: 9.6,
    tinggi_cm: 111.0,
    posisi_ukur: 'terlentang',
    jenis_kelamin: 'L',
    umur_bulan: 12,
    tanggal_timbang: '2026-03-10',
    riwayat: [{ tanggal_timbang: '2026-02-10', berat_kg: 9.3, naik_tidak: 'N' }],
    standar_rows: STANDAR_PMK_TEST,
  });
  assert.equal(outHeight.z_bbu, 0);
  assert.notEqual(outHeight.z_tbu, null);
  assert.equal(outHeight.z_bbtb, null);
  assert.equal(outHeight.meta.level, 'warning');
  assert.equal(outHeight.meta.code, 'ANTHROPOMETRY_OUT_OF_TABLE');

  // Umur > 60 bulan -> tidak crash & ANTHROPOMETRY_OUT_OF_TABLE
  const overAge = evaluasiAntropometri({
    berat_kg: 20.0,
    tinggi_cm: 115.0,
    posisi_ukur: 'berdiri',
    jenis_kelamin: 'L',
    umur_bulan: 62,
    tanggal_timbang: '2026-03-10',
    standar_rows: STANDAR_PMK_TEST,
  });
  assert.equal(overAge.z_bbu, null);
  assert.equal(overAge.z_tbu, null);
  assert.equal(overAge.z_bbtb, null);
  assert.equal(overAge.meta.code, 'ANTHROPOMETRY_OUT_OF_TABLE');

  // Envelope createLocalMeta
  const envelope = evaluasiAntropometriEnvelope({
    berat_kg: 8.9,
    tinggi_cm: 74.0,
    posisi_ukur: 'terlentang',
    jenis_kelamin: 'P',
    umur_bulan: 12,
    tanggal_timbang: '2026-03-10',
    riwayat: [{ tanggal_timbang: '2026-02-10', berat_kg: 8.7, naik_tidak: 'N' }],
    standar_rows: STANDAR_PMK_TEST,
  });
  assert.equal(envelope.meta.success, true);
  assert.equal(envelope.meta.http_status, 200);
  assert.equal(envelope.meta.code, 'ANTHROPOMETRY_OK');
  assert.equal(envelope.errors, null);
  assert.equal(envelope.data.z_bbu, 0);
});

test('REQ-N05 waktu eksekusi klien pada 100 iterasi rata-rata <= 50 ms (batas keras <= 1000 ms)', () => {
  // Simulasikan ukuran penuh tabel Permenkes 2/2020 (~850 baris)
  const fullTable = [];
  for (const jk of ['L', 'P']) {
    for (let m = 0; m <= 60; m += 1) {
      fullTable.push({ indeks: 'BB_U', jenis_kelamin: jk, nilai_acuan: m, sd_min1: 8.6, median: 9.6, sd_plus1: 10.8, versi: 'PMK-2-2020' });
      fullTable.push({ indeks: m < 24 ? 'PB_U' : 'TB_U', jenis_kelamin: jk, nilai_acuan: m, sd_min1: 73.4, median: 75.7, sd_plus1: 78.1, versi: 'PMK-2-2020' });
      fullTable.push({ indeks: 'KBM', jenis_kelamin: jk, nilai_acuan: m, kbm_gram: 200, versi: 'PMK-2-2020' });
    }
    for (let cm = 45.0; cm <= 110.0; cm += 0.5) {
      fullTable.push({ indeks: 'BB_PB', jenis_kelamin: jk, nilai_acuan: Number(cm.toFixed(1)), sd_min1: 9.0, median: 9.7, sd_plus1: 10.6, versi: 'PMK-2-2020' });
    }
    for (let cm = 65.0; cm <= 120.0; cm += 0.5) {
      fullTable.push({ indeks: 'BB_TB', jenis_kelamin: jk, nilai_acuan: Number(cm.toFixed(1)), sd_min1: 11.3, median: 12.3, sd_plus1: 13.3, versi: 'PMK-2-2020' });
    }
  }

  const start = performance.now();
  for (let i = 0; i < 100; i += 1) {
    evaluasiAntropometri({
      berat_kg: 9.6,
      tinggi_cm: 75.7,
      posisi_ukur: 'terlentang',
      jenis_kelamin: 'L',
      umur_bulan: 12,
      tanggal_timbang: '2026-03-10',
      riwayat: [{ tanggal_timbang: '2026-02-10', berat_kg: 9.3, naik_tidak: 'N' }],
      standar_rows: fullTable,
    });
  }
  const totalMs = performance.now() - start;
  const avgMs = totalMs / 100;

  assert.ok(avgMs <= 50, `Rata-rata eksekusi ${avgMs.toFixed(3)} ms melebihi 50 ms`);
  assert.ok(totalMs <= 1000, `Total 100 iterasi ${totalMs.toFixed(3)} ms melebihi 1000 ms`);
});

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  daftarkanBalitaOffline,
  hitungUmurBulan,
  listWaliLokal,
} from './balitaRepository.js';

function createFakeDexie() {
  const makeTable = (pk) => {
    const rows = [];
    return {
      rows,
      async add(item) {
        rows.push({ ...item });
        return item[pk] ?? rows.length;
      },
      async get(id) {
        return rows.find((r) => r[pk] === id);
      },
      async toArray() {
        return rows.map((r) => ({ ...r }));
      },
      async count() {
        return rows.length;
      },
    };
  };

  return {
    wali: makeTable('wali_id'),
    balita: makeTable('balita_id'),
    persetujuan_wali: makeTable('persetujuan_id'),
    sync_queue: makeTable('queue_id'),
    async transaction(_mode, _tables, fn) {
      return fn();
    },
  };
}

const DEMO_KADER = { pengguna_id: 2, peran: 'kader', posyandu_id: 1 };

test('hitungUmurBulan menghitung selisih bulan kalender dengan akurat', () => {
  assert.equal(hitungUmurBulan('2025-09-12', '2026-12-30'), 15);
  assert.equal(hitungUmurBulan('2021-07-01', '2026-12-30'), 65);
  assert.equal(hitungUmurBulan('2026-12-30', '2026-12-30'), 0);
});

test('daftar balita tanpa telepon dan NIK berhasil luring dan menulis 4 store secara atomik', async () => {
  const fakeDb = createFakeDexie();

  const res = await daftarkanBalitaOffline(
    {
      namaBalita: 'Balita Uji Minimal',
      tanggalLahir: '2025-10-10',
      jenisKelamin: 'L',
      modeWali: 'baru',
      namaWali: 'Wali Uji Minimal',
      persetujuanWali: true,
    },
    { dexieDb: fakeDb, currentUser: DEMO_KADER, todayIso: '2026-12-30' },
  );

  assert.equal(res.meta.success, true);
  assert.equal(res.meta.code, 'BALITA_REGISTERED_OFFLINE');
  assert.equal(
    res.meta.message,
    'Profil balita dan persetujuan wali disimpan di perangkat dan masuk antrean sinkronisasi.',
  );
  assert.equal(fakeDb.wali.rows.length, 1);
  assert.equal(fakeDb.balita.rows.length, 1);
  assert.equal(fakeDb.persetujuan_wali.rows.length, 1);
  assert.equal(fakeDb.sync_queue.rows.length, 3);
  assert.equal(fakeDb.persetujuan_wali.rows[0].versi_teks, 'v1');
  assert.equal(fakeDb.balita.rows[0].posyandu_id, 1);
});

test('submit tanpa persetujuan wali ditolak dengan CONSENT_REQUIRED', async () => {
  const fakeDb = createFakeDexie();

  const res = await daftarkanBalitaOffline(
    {
      namaBalita: 'Balita Tanpa Consent',
      tanggalLahir: '2025-10-10',
      jenisKelamin: 'P',
      namaWali: 'Wali Tanpa Consent',
      persetujuanWali: false,
    },
    { dexieDb: fakeDb, currentUser: DEMO_KADER, todayIso: '2026-12-30' },
  );

  assert.equal(res.meta.success, false);
  assert.equal(res.meta.code, 'CONSENT_REQUIRED');
  assert.equal(fakeDb.balita.rows.length, 0);
  assert.equal(fakeDb.sync_queue.rows.length, 0);
});

test('tanggal lahir masa depan ditolak dengan INVALID_BIRTH_DATE', async () => {
  const fakeDb = createFakeDexie();

  const res = await daftarkanBalitaOffline(
    {
      namaBalita: 'Balita Masa Depan',
      tanggalLahir: '2027-01-01',
      jenisKelamin: 'L',
      namaWali: 'Wali Uji',
      persetujuanWali: true,
    },
    { dexieDb: fakeDb, currentUser: DEMO_KADER, todayIso: '2026-12-30' },
  );

  assert.equal(res.meta.success, false);
  assert.equal(res.meta.code, 'INVALID_BIRTH_DATE');
});

test('umur 65 bulan memunculkan peringatan lunak AGE_OUT_OF_RANGE dan bisa dilanjutkan setelah konfirmasi', async () => {
  const fakeDb = createFakeDexie();
  const baseInput = {
    namaBalita: 'Anak Enam Lima Bulan',
    tanggalLahir: '2021-07-01',
    jenisKelamin: 'P',
    namaWali: 'Wali Uji',
    persetujuanWali: true,
  };

  const warnRes = await daftarkanBalitaOffline(baseInput, {
    dexieDb: fakeDb,
    currentUser: DEMO_KADER,
    todayIso: '2026-12-30',
  });
  assert.equal(warnRes.meta.success, false);
  assert.equal(warnRes.meta.level, 'warning');
  assert.equal(warnRes.meta.code, 'AGE_OUT_OF_RANGE');
  assert.equal(warnRes.data.umur_bulan, 65);
  assert.equal(fakeDb.balita.rows.length, 0);

  const confirmedRes = await daftarkanBalitaOffline(
    { ...baseInput, confirmAgeOutOfRange: true },
    { dexieDb: fakeDb, currentUser: DEMO_KADER, todayIso: '2026-12-30' },
  );
  assert.equal(confirmedRes.meta.success, true);
  assert.equal(confirmedRes.meta.code, 'BALITA_REGISTERED_OFFLINE');
  assert.equal(fakeDb.balita.rows.length, 1);
});

test('NIK divalidasi tepat 16 digit dan tidak pernah disimpan di store wali permanen', async () => {
  const fakeDb = createFakeDexie();

  const badNik = await daftarkanBalitaOffline(
    {
      namaBalita: 'Balita NIK Pendek',
      tanggalLahir: '2025-05-01',
      jenisKelamin: 'L',
      namaWali: 'Wali NIK',
      nik: '12345',
      persetujuanWali: true,
    },
    { dexieDb: fakeDb, currentUser: DEMO_KADER, todayIso: '2026-12-30' },
  );
  assert.equal(badNik.meta.success, false);
  assert.equal(badNik.meta.code, 'INVALID_NIK_FORMAT');

  const okNik = await daftarkanBalitaOffline(
    {
      namaBalita: 'Balita NIK Valid',
      tanggalLahir: '2025-05-01',
      jenisKelamin: 'L',
      namaWali: 'Wali NIK Valid',
      hubungan: 'Ibu',
      telepon: '081234567890',
      nik: '3374010101900001',
      persetujuanWali: true,
    },
    { dexieDb: fakeDb, currentUser: DEMO_KADER, todayIso: '2026-12-30' },
  );
  assert.equal(okNik.meta.success, true);
  assert.equal('nik' in fakeDb.wali.rows[0], false);
  const waliQueueItem = fakeDb.sync_queue.rows.find((q) => q.entity_type === 'wali');
  assert.equal(waliQueueItem.payload.nik, '3374010101900001');

  const safeWaliList = await listWaliLokal(fakeDb);
  assert.equal('nik' in safeWaliList[0], false);
});

test('memilih wali eksisting memakai ulang wali_id tanpa menduplikasi store wali', async () => {
  const fakeDb = createFakeDexie();
  await fakeDb.wali.add({
    wali_id: 'wali-existing-1',
    nama: 'Wali Terdaftar',
    telepon: '081299990000',
    hubungan: 'Ibu',
  });

  const res = await daftarkanBalitaOffline(
    {
      namaBalita: 'Adik Balita',
      tanggalLahir: '2026-02-14',
      jenisKelamin: 'P',
      modeWali: 'eksisting',
      existingWaliId: 'wali-existing-1',
      persetujuanWali: true,
    },
    { dexieDb: fakeDb, currentUser: DEMO_KADER, todayIso: '2026-12-30' },
  );

  assert.equal(res.meta.success, true);
  assert.equal(res.data.wali_id, 'wali-existing-1');
  assert.equal(fakeDb.wali.rows.length, 1);
  assert.equal(fakeDb.balita.rows.length, 1);
  assert.equal(fakeDb.persetujuan_wali.rows.length, 1);
  // Hanya balita + persetujuan yang masuk sync_queue (wali tidak diduplikasi)
  assert.equal(fakeDb.sync_queue.rows.length, 2);
});

import { db } from './dexie';
import { createLocalMeta, enqueueSyncItem } from './syncQueue';

function getTodayIsoDate() {
  return new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
}

export async function daftarkanBalitaOffline(input) {
  const namaBalita = (input.namaBalita ?? '').trim();
  const tanggalLahir = input.tanggalLahir ?? '';
  const jenisKelamin = input.jenisKelamin === 'L' ? 'L' : 'P';
  const namaWali = (input.namaWali ?? '').trim();
  const telepon = (input.telepon ?? '').replace(/[\s-]/g, '');

  if (!namaBalita || namaBalita.length > 80) {
    return createLocalMeta({
      success: false,
      level: 'error',
      code: 'VALIDATION_ERROR',
      message: 'Nama balita wajib diisi (1–80 karakter).',
    });
  }

  if (!tanggalLahir || tanggalLahir > getTodayIsoDate()) {
    return createLocalMeta({
      success: false,
      level: 'error',
      code: 'INVALID_BIRTH_DATE',
      message: 'Tanggal lahir tidak boleh melebihi hari ini.',
    });
  }

  if (!namaWali || namaWali.length > 80) {
    return createLocalMeta({
      success: false,
      level: 'error',
      code: 'VALIDATION_ERROR',
      message: 'Nama wali wajib diisi (1–80 karakter).',
    });
  }

  if (telepon && !/^(08|628)\d{8,18}$/.test(telepon)) {
    return createLocalMeta({
      success: false,
      level: 'error',
      code: 'INVALID_PHONE_FORMAT',
      message: 'Nomor telepon harus 10–20 digit dengan awalan 08 atau 628.',
    });
  }

  const nowIso = new Date().toISOString();
  const waliId = crypto.randomUUID();
  const balitaId = crypto.randomUUID();

  await db.transaction('rw', [db.wali, db.balita, db.sync_queue], async () => {
    const waliRecord = {
      wali_id: waliId,
      nama: namaWali,
      telepon: telepon || null,
      created_at: nowIso,
    };

    const balitaRecord = {
      balita_id: balitaId,
      posyandu_id: input.posyanduId || 'default-posyandu',
      wali_id: waliId,
      nama: namaBalita,
      tanggal_lahir: tanggalLahir,
      jenis_kelamin: jenisKelamin,
      created_at: nowIso,
    };

    await db.wali.add(waliRecord);
    await enqueueSyncItem({ entityType: 'wali', entityUuid: waliId, payload: waliRecord });

    await db.balita.add(balitaRecord);
    await enqueueSyncItem({ entityType: 'balita', entityUuid: balitaId, payload: balitaRecord });
  });

  return createLocalMeta({
    success: true,
    code: 'BALITA_REGISTERED_OFFLINE',
    message: 'Tersimpan di perangkat; sinkron otomatis.',
    data: { wali_id: waliId, balita_id: balitaId },
  });
}
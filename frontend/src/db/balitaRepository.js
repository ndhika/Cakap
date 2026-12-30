import { db } from './dexie.js';
import { getStoredUser } from '../services/auth.js';
import { createLocalMeta, enqueueSyncItem } from './syncQueue.js';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PHONE_RE = /^(08|628)\d{8,18}$/;
const NIK_RE = /^\d{16}$/;

export function getTodayIsoDate(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function hitungUmurBulan(tanggalLahir, todayIso = getTodayIsoDate()) {
  if (!ISO_DATE_RE.test(tanggalLahir) || !ISO_DATE_RE.test(todayIso)) {
    return null;
  }
  const [by, bm, bd] = tanggalLahir.split('-').map(Number);
  const [ty, tm, td] = todayIso.split('-').map(Number);
  let months = (ty - by) * 12 + (tm - bm);
  if (td < bd) {
    months -= 1;
  }
  return months;
}

export async function listWaliLokal(dexieDb = db) {
  const rows = await dexieDb.wali.toArray();
  return rows
    .map((item) => {
      const { nik: _nik, nik_terenkripsi: _nikEnc, ...safe } = item;
      return safe;
    })
    .sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || ''), 'id'));
}

export async function daftarkanBalitaOffline(
  input,
  {
    dexieDb = db,
    currentUser = getStoredUser(),
    todayIso = getTodayIsoDate(),
  } = {},
) {
  const namaBalita = String(input.namaBalita ?? '').trim();
  const tanggalLahir = String(input.tanggalLahir ?? '').trim();
  const jenisKelamin = input.jenisKelamin;
  const modeWali = input.modeWali === 'eksisting' ? 'eksisting' : 'baru';
  const existingWaliId = String(input.existingWaliId ?? '').trim();
  const namaWali = String(input.namaWali ?? '').trim();
  const hubungan = String(input.hubungan ?? '').trim();
  const telepon = String(input.telepon ?? '').replace(/[\s-]/g, '');
  const nik = String(input.nik ?? '').replace(/\s+/g, '');
  const persetujuanWali = Boolean(input.persetujuanWali);
  const confirmAgeOutOfRange = Boolean(input.confirmAgeOutOfRange);

  if (!namaBalita || namaBalita.length > 80) {
    return createLocalMeta({
      success: false,
      level: 'error',
      code: 'VALIDATION_ERROR',
      message: 'Nama balita wajib diisi (1 sampai 80 karakter).',
      errors: { nama_balita: ['Nama balita wajib diisi (maksimal 80 karakter).'] },
    });
  }

  if (!ISO_DATE_RE.test(tanggalLahir) || tanggalLahir > todayIso) {
    return createLocalMeta({
      success: false,
      level: 'error',
      code: 'INVALID_BIRTH_DATE',
      message: 'Tanggal lahir wajib diisi dan tidak boleh melebihi hari ini.',
      errors: { tanggal_lahir: ['Tanggal lahir tidak boleh melebihi hari ini.'] },
    });
  }

  if (jenisKelamin !== 'L' && jenisKelamin !== 'P') {
    return createLocalMeta({
      success: false,
      level: 'error',
      code: 'VALIDATION_ERROR',
      message: 'Pilih jenis kelamin balita.',
      errors: { jenis_kelamin: ['Jenis kelamin harus Laki-laki atau Perempuan.'] },
    });
  }

  if (modeWali === 'eksisting') {
    if (!existingWaliId) {
      return createLocalMeta({
        success: false,
        level: 'error',
        code: 'VALIDATION_ERROR',
        message: 'Pilih orang tua atau wali yang sudah terdaftar.',
        errors: { wali_id: ['Wali terdaftar wajib dipilih.'] },
      });
    }
  } else {
    if (!namaWali || namaWali.length > 80) {
      return createLocalMeta({
        success: false,
        level: 'error',
        code: 'VALIDATION_ERROR',
        message: 'Nama wali wajib diisi (1 sampai 80 karakter).',
        errors: { nama_wali: ['Nama wali wajib diisi (maksimal 80 karakter).'] },
      });
    }

    if (hubungan.length > 20) {
      return createLocalMeta({
        success: false,
        level: 'error',
        code: 'VALIDATION_ERROR',
        message: 'Hubungan wali maksimal 20 karakter.',
        errors: { hubungan: ['Hubungan wali maksimal 20 karakter.'] },
      });
    }

    if (telepon && !PHONE_RE.test(telepon)) {
      return createLocalMeta({
        success: false,
        level: 'error',
        code: 'INVALID_PHONE_FORMAT',
        message: 'Nomor telepon harus 10 sampai 20 digit dengan awalan 08 atau 628.',
        errors: { telepon: ['Gunakan format 08... atau 628... (10-20 digit).'] },
      });
    }

    if (nik && !NIK_RE.test(nik)) {
      return createLocalMeta({
        success: false,
        level: 'error',
        code: 'INVALID_NIK_FORMAT',
        message: 'NIK harus terdiri dari tepat 16 digit angka.',
        errors: { nik: ['NIK wajib 16 digit angka jika diisi.'] },
      });
    }
  }

  if (!persetujuanWali) {
    return createLocalMeta({
      success: false,
      level: 'error',
      code: 'CONSENT_REQUIRED',
      message: 'Persetujuan orang tua/wali wajib dicentang sebelum menyimpan profil balita.',
      errors: { persetujuan_wali: ['Centang persetujuan pencatatan data terlebih dahulu.'] },
    });
  }

  const umurBulan = hitungUmurBulan(tanggalLahir, todayIso);
  if (umurBulan !== null && umurBulan > 60 && !confirmAgeOutOfRange) {
    return createLocalMeta({
      success: false,
      level: 'warning',
      code: 'AGE_OUT_OF_RANGE',
      message: `Umur anak saat ini ${umurBulan} bulan (di atas rentang standar balita 0-60 bulan). Pastikan tanggal lahir benar atau konfirmasi untuk melanjutkan.`,
      data: { umur_bulan: umurBulan },
    });
  }

  if (modeWali === 'eksisting') {
    const existingWali = await dexieDb.wali.get(existingWaliId);
    if (!existingWali) {
      return createLocalMeta({
        success: false,
        level: 'error',
        code: 'VALIDATION_ERROR',
        message: 'Data wali yang dipilih tidak ditemukan di perangkat.',
        errors: { wali_id: ['Pilih wali lain atau buat data wali baru.'] },
      });
    }
  }

  const nowIso = new Date().toISOString();
  const waliId = modeWali === 'eksisting' ? existingWaliId : crypto.randomUUID();
  const balitaId = crypto.randomUUID();
  const persetujuanId = crypto.randomUUID();
  const posyanduId = Number(input.posyanduId ?? currentUser?.posyandu_id) || 1;
  const dicatatOleh = currentUser?.pengguna_id ?? null;

  await dexieDb.transaction(
    'rw',
    [dexieDb.wali, dexieDb.balita, dexieDb.persetujuan_wali, dexieDb.sync_queue],
    async () => {
      if (modeWali === 'baru') {
        // NIK tidak pernah disimpan di store permanen wali; hanya dititipkan sementara pada payload sync_queue.
        const waliLocalRecord = {
          wali_id: waliId,
          nama: namaWali,
          telepon: telepon || null,
          hubungan: hubungan || null,
          dibuat_pada: nowIso,
        };
        const waliSyncPayload = nik
          ? { ...waliLocalRecord, nik }
          : waliLocalRecord;

        await dexieDb.wali.add(waliLocalRecord);
        await enqueueSyncItem(
          { entityType: 'wali', entityUuid: waliId, payload: waliSyncPayload },
          dexieDb,
        );
      }

      const balitaRecord = {
        balita_id: balitaId,
        posyandu_id: posyanduId,
        wali_id: waliId,
        nama: namaBalita,
        tanggal_lahir: tanggalLahir,
        jenis_kelamin: jenisKelamin,
        punya_kms: input.punyaKms !== false,
        dibuat_pada: nowIso,
      };

      const persetujuanRecord = {
        persetujuan_id: persetujuanId,
        balita_id: balitaId,
        wali_id: waliId,
        versi_teks: 'v1',
        disetujui_pada: nowIso,
        dicatat_oleh: dicatatOleh,
      };

      await dexieDb.balita.add(balitaRecord);
      await enqueueSyncItem(
        { entityType: 'balita', entityUuid: balitaId, payload: balitaRecord },
        dexieDb,
      );

      await dexieDb.persetujuan_wali.add(persetujuanRecord);
      await enqueueSyncItem(
        {
          entityType: 'persetujuan',
          entityUuid: persetujuanId,
          payload: persetujuanRecord,
        },
        dexieDb,
      );
    },
  );

  return createLocalMeta({
    success: true,
    level: 'success',
    code: 'BALITA_REGISTERED_OFFLINE',
    message:
      'Profil balita dan persetujuan wali disimpan di perangkat dan masuk antrean sinkronisasi.',
    data: {
      wali_id: waliId,
      balita_id: balitaId,
      persetujuan_id: persetujuanId,
      umur_bulan: umurBulan,
    },
  });
}

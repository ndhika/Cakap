import { db } from './dexie';
import { createLocalMeta, enqueueSyncItem } from './syncQueue';
import {
  evaluasiAntropometri,
  hitungUmurBulan,
  UMUR_TRANSISI_BULAN,
} from '../engine/antropometri';

const BATAS_BERAT = {
  min: 0.5,
  max: 40.0,
  confirmLow: 1.5,
  confirmHigh: 35.0,
  maxDecimals: 2,
};

const BATAS_TINGGI = {
  min: 30.0,
  max: 130.0,
};

function getTodayIsoDate() {
  return new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
}

function errorMeta(code, message) {
  return createLocalMeta({ success: false, level: 'error', code, message });
}

function warningConfirmMeta(code, message, confirmType) {
  return createLocalMeta({
    success: false,
    level: 'warning',
    code,
    message,
    extraMeta: { confirm_type: confirmType },
  });
}

function parseDecimal(raw) {
  const str = String(raw ?? '').trim().replace(',', '.');
  if (!str) return { empty: true, invalid: false, value: null, decimals: 0 };
  if (!/^-?\d+(\.\d+)?$/.test(str)) {
    return { empty: false, invalid: true, value: null, decimals: 0 };
  }
  const decimals = str.includes('.') ? str.split('.')[1].length : 0;
  return { empty: false, invalid: false, value: Number(str), decimals };
}

function validasiInputPenimbangan({ balita, tanggalTimbang, beratRaw, tinggiRaw, confirmedWeight }) {
  const today = getTodayIsoDate();
  if (!tanggalTimbang || tanggalTimbang < balita.tanggal_lahir || tanggalTimbang > today) {
    return errorMeta(
      'INVALID_WEIGH_DATE',
      `Tanggal timbang harus di antara tanggal lahir (${balita.tanggal_lahir}) sampai hari ini (${today}).`,
    );
  }

  const berat = parseDecimal(beratRaw);
  if (berat.empty || berat.invalid) {
    return errorMeta('INVALID_WEIGHT_FORMAT', 'Berat badan wajib diisi dengan angka yang valid.');
  }
  if (berat.decimals > BATAS_BERAT.maxDecimals) {
    return errorMeta(
      'INVALID_WEIGHT_PRECISION',
      'Berat badan maksimal 2 angka di belakang koma (contoh: 8.45).',
    );
  }
  if (berat.value < BATAS_BERAT.min || berat.value > BATAS_BERAT.max) {
    return errorMeta(
      'WEIGHT_OUT_OF_BOUNDS',
      `Berat badan harus di antara ${BATAS_BERAT.min.toFixed(2)} kg sampai ${BATAS_BERAT.max.toFixed(2)} kg.`,
    );
  }

  const perluKonfirmasiBerat =
    berat.value < BATAS_BERAT.confirmLow || berat.value > BATAS_BERAT.confirmHigh;
  if (perluKonfirmasiBerat && !confirmedWeight) {
    const alasan = berat.value < BATAS_BERAT.confirmLow ? 'sangat rendah (BBLR)' : 'sangat tinggi';
    return warningConfirmMeta(
      'WEIGHT_CONFIRM_REQUIRED',
      `Berat ${berat.value.toFixed(2)} kg tergolong ${alasan}. Pastikan angka sudah benar sebelum disimpan.`,
      'weight',
    );
  }

  const tinggi = parseDecimal(tinggiRaw);
  if (tinggi.empty || tinggi.invalid) {
    return errorMeta('INVALID_HEIGHT_FORMAT', 'Tinggi/panjang badan wajib diisi dengan angka yang valid.');
  }
  if (tinggi.value < BATAS_TINGGI.min || tinggi.value > BATAS_TINGGI.max) {
    return errorMeta(
      'HEIGHT_OUT_OF_BOUNDS',
      `Tinggi/panjang badan harus di antara ${BATAS_TINGGI.min.toFixed(1)} cm sampai ${BATAS_TINGGI.max.toFixed(1)} cm.`,
    );
  }

  return { ok: true, beratKg: berat.value, tinggiCm: tinggi.value };
}

async function ambilRiwayatDenganStatus(balitaId) {
  const riwayatRaw = await db.penimbangan.where('balita_id').equals(balitaId).toArray();
  if (riwayatRaw.length === 0) return [];

  const ids = riwayatRaw.map((r) => r.penimbangan_id);
  const statusList = await db.status_gizi.where('penimbangan_id').anyOf(ids).toArray();
  const statusMap = new Map(statusList.map((s) => [s.penimbangan_id, s]));

  return riwayatRaw.map((r) => ({
    ...r,
    status_gizi: statusMap.get(r.penimbangan_id) || null,
  }));
}

export function getDefaultPosisiUkur(tanggalLahir, tanggalTimbang) {
  const umur = hitungUmurBulan(tanggalLahir, tanggalTimbang);
  return umur !== null && umur >= UMUR_TRANSISI_BULAN ? 'berdiri' : 'terlentang';
}

export async function getDaftarBalita() {
  const list = await db.balita.toArray();
  return list.sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id'));
}

export async function simpanPenimbanganOffline(input = {}) {
  const {
    balitaId,
    tanggalTimbang = '',
    beratKg: beratRaw,
    tinggiCm: tinggiRaw,
    posisiUkur = 'terlentang',
    confirmedWeight = false,
    confirmedDuplicate = false,
  } = input;

  if (!balitaId) {
    return errorMeta('BALITA_REQUIRED', 'Pilih balita terlebih dahulu.');
  }

  const balita = await db.balita.get(balitaId);
  if (!balita) {
    return errorMeta('BALITA_NOT_FOUND', 'Data balita tidak ditemukan di penyimpanan lokal.');
  }

  const valid = validasiInputPenimbangan({
    balita,
    tanggalTimbang,
    beratRaw,
    tinggiRaw,
    confirmedWeight,
  });
  if (!valid.ok) return valid;

  const riwayat = await ambilRiwayatDenganStatus(balita.balita_id);
  const targetYm = tanggalTimbang.slice(0, 7);
  const isDuplicateMonth = riwayat.some(
    (item) => String(item.tanggal_timbang || '').slice(0, 7) === targetYm,
  );
  if (isDuplicateMonth && !confirmedDuplicate) {
    return warningConfirmMeta(
      'DUPLICATE_MONTH_ENTRY',
      `Balita ini sudah ditimbang pada bulan ${targetYm}. Tetap simpan penimbangan baru?`,
      'duplicate',
    );
  }

  const standarRows = await db.standar_antropometri.toArray();
  const evaluasi = evaluasiAntropometri({
    berat_kg: valid.beratKg,
    tinggi_cm: valid.tinggiCm,
    posisi_ukur: posisiUkur,
    jenis_kelamin: balita.jenis_kelamin,
    tanggal_lahir: balita.tanggal_lahir,
    tanggal_timbang: tanggalTimbang,
    riwayat,
    standar_rows: standarRows,
  });

  const nowIso = new Date().toISOString();
  const penimbanganId = crypto.randomUUID();

  const penimbanganRecord = {
    penimbangan_id: penimbanganId,
    balita_id: balita.balita_id,
    tanggal_timbang: tanggalTimbang,
    berat_kg: valid.beratKg,
    tinggi_cm: valid.tinggiCm,
    posisi_ukur: posisiUkur,
    tinggi_koreksi_cm: evaluasi.tinggi_koreksi_cm,
    umur_bulan: evaluasi.umur_bulan,
    dibuat_pada: nowIso,
  };

  const statusGiziRecord = {
    penimbangan_id: penimbanganId,
    z_bbu: evaluasi.z_bbu,
    z_tbu: evaluasi.z_tbu,
    z_bbtb: evaluasi.z_bbtb,
    kategori_bbu: evaluasi.kategori_bbu,
    kategori_tbu: evaluasi.kategori_tbu,
    kategori_bbtb: evaluasi.kategori_bbtb,
    naik_tidak: evaluasi.naik_tidak,
    dua_t: evaluasi.dua_t,
    bgm: evaluasi.bgm,
    selisih_gram: evaluasi.selisih_gram,
    kbm_gram: evaluasi.kbm_gram,
    perlu_rujukan: evaluasi.perlu_rujukan,
    alasan_rujukan: evaluasi.alasan_rujukan,
    versi_standar: evaluasi.versi_standar,
    dihitung_pada: nowIso,
  };

  await db.transaction('rw', [db.penimbangan, db.status_gizi, db.sync_queue], async () => {
    await db.penimbangan.add(penimbanganRecord);
    await enqueueSyncItem({
      entityType: 'penimbangan',
      entityUuid: penimbanganId,
      payload: penimbanganRecord,
    });
    await db.status_gizi.add(statusGiziRecord);
    await enqueueSyncItem({
      entityType: 'status_gizi',
      entityUuid: penimbanganId,
      payload: statusGiziRecord,
    });
  });

  const isReferral = Boolean(evaluasi.perlu_rujukan);
  return createLocalMeta({
    success: true,
    level: isReferral ? 'warning' : 'info',
    code: isReferral ? 'WEIGHING_SAVED_LOCAL_REFERRAL' : 'WEIGHING_SAVED_LOCAL_NORMAL',
    message: isReferral
      ? 'Penimbangan tersimpan di perangkat. Perlu rujukan segera.'
      : 'Penimbangan tersimpan di perangkat; sinkron otomatis.',
    data: { penimbangan: penimbanganRecord, status_gizi: statusGiziRecord, evaluasi, balita },
    extraMeta: { warnings: evaluasi.meta?.warnings || [] },
  });
}
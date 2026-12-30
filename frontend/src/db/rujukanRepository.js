import { db } from './dexie.js';
import { createLocalMeta, enqueueSyncItem } from './syncQueue.js';

const TICKET_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TICKET_LENGTH = 6;
const MAX_INITIAL_LENGTH = 3;

export const STATUS_KIRIM_VALID = Object.freeze([
  'belum',
  'terkirim',
  'gagal',
  'qr_luring',
]);

/**
 * Generator kode tiket unik format `TKT-XXXXXX` tanpa karakter ambigu (0, O, 1, I).
 */
export function generateKodeTiket() {
  const bytes = new Uint8Array(TICKET_LENGTH);
  globalThis.crypto.getRandomValues(bytes);

  const suffix = Array.from(bytes, (b) => TICKET_ALPHABET[b % TICKET_ALPHABET.length]).join('');
  return `TKT-${suffix}`;
}

/**
 * Ambil inisial nama balita (kapital, maks. 3 huruf) — konsisten dengan MockWhatsappService.php.
 * Contoh: "Bima Pratama" -> "BP", "Bima Pratama Putra Wijaya" -> "BPP".
 */
export function inisialNama(nama = '') {
  const initials = String(nama)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, MAX_INITIAL_LENGTH)
    .map((word) => word[0].toUpperCase())
    .join('');

  return initials || 'AN';
}

/**
 * Susun payload QR luring yang strictly zero-PII (tanpa NIK & tanpa nama lengkap).
 */
export function buildQrPayload({ kode_tiket, nama_balita, umur_bulan, alasan }) {
  return {
    kode_tiket: String(kode_tiket),
    inisial: inisialNama(nama_balita),
    umur_bulan: Number(umur_bulan),
    alasan: String(alasan || ''),
  };
}

/**
 * Terbitkan tiket rujukan secara idempoten (maks. 1 tiket per `penimbangan_id`).
 * Menulis atomik ke `db.rujukan` dan `sync_queue` agar aman saat luring.
 */
export async function issueRujukanTicket({
  balita_id,
  penimbangan_id,
  alasan,
  diterbitkan_oleh = null,
}) {
  if (!balita_id || !penimbangan_id) {
    return createLocalMeta({
      success: false,
      level: 'error',
      code: 'VALIDATION_ERROR',
      message: 'balita_id dan penimbangan_id wajib diisi untuk menerbitkan tiket rujukan.',
    });
  }

  const existing = await db.rujukan
    .where('penimbangan_id')
    .equals(penimbangan_id)
    .first();

  if (existing) {
    return createLocalMeta({
      success: true,
      level: 'info',
      code: 'REFERRAL_TICKET_ISSUED',
      message: 'Tiket rujukan untuk penimbangan ini sudah tersedia.',
      data: existing,
    });
  }

  const nowIso = new Date().toISOString();
  const rujukan = {
    rujukan_id: globalThis.crypto.randomUUID(),
    kode_tiket: generateKodeTiket(),
    balita_id,
    penimbangan_id,
    alasan: alasan || 'Perlu evaluasi lebih lanjut oleh Bidan/Petugas Gizi',
    status: 'terbit',
    status_kirim: 'belum',
    dikirim_pada: null,
    diterbitkan_oleh,
    diterbitkan_pada: nowIso,
  };

  await db.transaction('rw', db.rujukan, db.sync_queue, async () => {
    await db.rujukan.add(rujukan);
    await enqueueSyncItem(
      {
        entityType: 'rujukan',
        entityUuid: rujukan.rujukan_id,
        action: 'CREATE',
        payload: rujukan,
      },
      db,
    );
  });

  return createLocalMeta({
    success: true,
    level: 'success',
    code: 'REFERRAL_TICKET_ISSUED',
    message: 'Tiket rujukan berhasil diterbitkan secara luring.',
    data: rujukan,
  });
}

/**
 * Perbarui status distribusi tiket rujukan tanpa pernah menghapus tiket.
 */
export async function updateStatusKirimRujukan(rujukan_id, status_kirim) {
  if (!STATUS_KIRIM_VALID.includes(status_kirim)) {
    return createLocalMeta({
      success: false,
      level: 'error',
      code: 'INVALID_DELIVERY_STATUS',
      message: `Status kirim tidak valid: ${status_kirim}`,
    });
  }

  const dikirim_pada = new Date().toISOString();
  await db.rujukan.update(rujukan_id, { status_kirim, dikirim_pada });
  const updated = await db.rujukan.get(rujukan_id);

  const isQr = status_kirim === 'qr_luring';
  const isGagal = status_kirim === 'gagal';

  return createLocalMeta({
    success: true,
    level: isGagal ? 'warning' : 'success',
    code: isGagal
      ? 'REFERRAL_WA_FALLBACK_QR'
      : isQr
        ? 'REFERRAL_SHARED_QR'
        : 'REFERRAL_SHARED_WA',
    message: isGagal
      ? 'Simulasi WhatsApp gagal. Gunakan QR Code luring atau kirim ulang.'
      : isQr
        ? 'Tiket siap dipindai melalui QR Code luring.'
        : 'Simulasi pengiriman tiket melalui WhatsApp berhasil dicatat.',
    data: updated,
  });
}
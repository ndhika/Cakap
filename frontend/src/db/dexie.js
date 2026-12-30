import Dexie from 'dexie';

export const db = new Dexie('cakap_local_db');

db.version(1).stores({
  wali: 'wali_id, telepon, nama',
  balita: 'balita_id, posyandu_id, wali_id, nama',
  persetujuan_wali: 'persetujuan_id, balita_id, wali_id',
  penimbangan: 'penimbangan_id, balita_id, tanggal_timbang',
  status_gizi: 'penimbangan_id, perlu_rujukan',
  rujukan: 'rujukan_id, kode_tiket, balita_id, penimbangan_id, status',
  standar_antropometri: 'standar_id, [indeks+jenis_kelamin+nilai_acuan]',
  sync_queue: '++queue_id, entity_type, entity_uuid, created_at',
});

/**
 * Mengembalikan jumlah item antrean yang akan dikirim ke POST /api/sync/push.
 * Entri pendamping status_gizi tidak dihitung ganda karena ikut disinkronkan bersama penimbangan.
 */
export async function getPendingQueueCount(dexieDb = db) {
  const rows = await dexieDb.sync_queue.toArray();
  return rows.filter((row) => row && row.entity_type !== 'status_gizi').length;
}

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
 * Mengembalikan jumlah item yang masih menunggu sinkronisasi ke server.
 */
export async function getPendingQueueCount() {
  return db.sync_queue.count();
}

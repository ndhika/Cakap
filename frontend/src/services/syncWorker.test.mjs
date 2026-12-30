import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildPushChunks,
  createSyncWorker,
  preparePushableQueueItems,
} from './syncWorker.js';
import { TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from './auth.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function createKaderStorage() {
  const storage = createMemoryStorage();
  storage.setItem(TOKEN_STORAGE_KEY, 'token-kader-test');
  storage.setItem(
    USER_STORAGE_KEY,
    JSON.stringify({
      pengguna_id: 2,
      username: 'kader01',
      nama: 'Kader Melati Demo',
      peran: 'kader',
      posyandu_id: 1,
    }),
  );
  return storage;
}

function createFakeDexie() {
  let nextQueueId = 1;
  const syncQueueRows = [];
  const rujukanRows = [];

  const sync_queue = {
    rows: syncQueueRows,
    async add(item) {
      const id = nextQueueId++;
      syncQueueRows.push({ ...item, queue_id: id });
      return id;
    },
    async toArray() {
      return syncQueueRows.map((r) => ({ ...r }));
    },
    async count() {
      return syncQueueRows.length;
    },
    async bulkDelete(ids) {
      const idSet = new Set(ids);
      for (let i = syncQueueRows.length - 1; i >= 0; i -= 1) {
        if (idSet.has(syncQueueRows[i].queue_id)) {
          syncQueueRows.splice(i, 1);
        }
      }
    },
  };

  const rujukan = {
    rows: rujukanRows,
    async add(item) {
      rujukanRows.push({ ...item });
      return item.rujukan_id;
    },
    async get(id) {
      return rujukanRows.find((r) => r.rujukan_id === id);
    },
    async update(id, patch) {
      const idx = rujukanRows.findIndex((r) => r.rujukan_id === id);
      if (idx === -1) return 0;
      rujukanRows[idx] = { ...rujukanRows[idx], ...patch };
      return 1;
    },
  };

  return { sync_queue, rujukan };
}

test('preparePushableQueueItems menjaga urutan induk-anak dan mengecualikan status_gizi dari push payload', () => {
  const sorted = preparePushableQueueItems([
    { queue_id: 1, entity_type: 'rujukan', entity_uuid: 'r-1', payload: { rujukan_id: 'r-1' }, created_at: '2026-12-30T01:00:00Z' },
    { queue_id: 2, entity_type: 'penimbangan', entity_uuid: 'p-2', payload: { penimbangan_id: 'p-2', tanggal_timbang: '2026-03-10' }, created_at: '2026-12-30T01:01:00Z' },
    { queue_id: 3, entity_type: 'status_gizi', entity_uuid: 'p-2', payload: { penimbangan_id: 'p-2' }, created_at: '2026-12-30T01:01:01Z' },
    { queue_id: 4, entity_type: 'penimbangan', entity_uuid: 'p-1', payload: { penimbangan_id: 'p-1', tanggal_timbang: '2026-02-10' }, created_at: '2026-12-30T01:02:00Z' },
    { queue_id: 5, entity_type: 'persetujuan_wali', entity_uuid: 'c-1', payload: { persetujuan_id: 'c-1' }, created_at: '2026-12-30T01:03:00Z' },
    { queue_id: 6, entity_type: 'balita', entity_uuid: 'b-1', payload: { balita_id: 'b-1' }, created_at: '2026-12-30T01:04:00Z' },
    { queue_id: 7, entity_type: 'wali', entity_uuid: 'w-1', payload: { wali_id: 'w-1' }, created_at: '2026-12-30T01:05:00Z' },
  ]);

  assert.deepEqual(
    sorted.map((x) => `${x.collection}:${x.entity_uuid}`),
    ['wali:w-1', 'balita:b-1', 'persetujuan:c-1', 'penimbangan:p-1', 'penimbangan:p-2', 'rujukan:r-1'],
  );
});

test('chunking otomatis memecah > 200 item menjadi batch <= 200 item sambil menjaga urutan induk', async () => {
  const fakeDb = createFakeDexie();
  const storage = createKaderStorage();

  // Masukkan 120 wali + 130 balita = 250 item (> 200)
  for (let i = 1; i <= 120; i += 1) {
    await fakeDb.sync_queue.add({
      entity_type: 'wali',
      entity_uuid: `w-${i}`,
      payload: { wali_id: `w-${i}`, nama: `Wali ${i}` },
      created_at: '2026-12-30T01:00:00Z',
    });
  }
  for (let i = 1; i <= 130; i += 1) {
    await fakeDb.sync_queue.add({
      entity_type: 'balita',
      entity_uuid: `b-${i}`,
      payload: { balita_id: `b-${i}`, wali_id: `w-${Math.min(i, 120)}` },
      created_at: '2026-12-30T01:01:00Z',
    });
  }

  const batchSizes = [];
  const batchWaliCounts = [];
  const mockRequest = async (path, options) => {
    assert.equal(path, '/sync/push');
    const body = JSON.parse(options.body);
    const total =
      body.wali.length +
      body.balita.length +
      body.persetujuan.length +
      body.penimbangan.length +
      body.rujukan.length;
    batchSizes.push(total);
    batchWaliCounts.push(body.wali.length);

    const syncedIds = [
      ...body.wali.map((x) => x.wali_id),
      ...body.balita.map((x) => x.balita_id),
    ];
    return {
      meta: { success: true, code: 'SYNC_PUSH_COMPLETED' },
      data: { synced_ids: syncedIds, ticket_updates: [], conflicts: [] },
    };
  };

  const worker = createSyncWorker({
    dexieDb: fakeDb,
    request: mockRequest,
    pullAfterPush: null,
    storage,
    maxBatchSize: 200,
    getOnline: () => true,
  });

  const res = await worker.syncNow();
  assert.equal(res.meta.code, 'SYNC_PUSH_COMPLETED');
  assert.deepEqual(batchSizes, [200, 50]);
  // Semua 120 wali dikirim di batch pertama sebelum sisa balita di batch kedua
  assert.deepEqual(batchWaliCounts, [120, 0]);
  assert.equal(fakeDb.sync_queue.rows.length, 0);
  assert.equal(worker.getState().pendingCount, 0);
});

test('simulasi 3 penimbangan offline + companion status_gizi + ticket_updates memperbarui db.rujukan', async () => {
  const fakeDb = createFakeDexie();
  const storage = createKaderStorage();
  let online = false;

  for (let i = 1; i <= 3; i += 1) {
    await fakeDb.sync_queue.add({
      entity_type: 'penimbangan',
      entity_uuid: `timbang-${i}`,
      payload: { penimbangan_id: `timbang-${i}`, balita_id: 'b-1', tanggal_timbang: `2026-0${i}-10`, berat_kg: 9.5, tinggi_cm: 75, posisi_ukur: 'terlentang' },
    });
    await fakeDb.sync_queue.add({
      entity_type: 'status_gizi',
      entity_uuid: `timbang-${i}`,
      payload: { penimbangan_id: `timbang-${i}`, naik_tidak: 'N' },
    });
  }

  await fakeDb.rujukan.add({
    rujukan_id: 'rujuk-1',
    kode_tiket: 'TKT-OLD123',
    balita_id: 'b-1',
    penimbangan_id: 'timbang-3',
  });
  await fakeDb.sync_queue.add({
    entity_type: 'rujukan',
    entity_uuid: 'rujuk-1',
    payload: { rujukan_id: 'rujuk-1', kode_tiket: 'TKT-OLD123', balita_id: 'b-1', penimbangan_id: 'timbang-3', alasan: '2T' },
  });

  const worker = createSyncWorker({
    dexieDb: fakeDb,
    request: async (_path, options) => {
      const body = JSON.parse(options.body);
      assert.equal(body.penimbangan.length, 3);
      assert.equal(body.rujukan.length, 1);
      assert.equal('status_gizi' in body, false);
      return {
        meta: { success: true, code: 'SYNC_PUSH_COMPLETED' },
        data: {
          synced_ids: ['timbang-1', 'timbang-2', 'timbang-3', 'rujuk-1'],
          ticket_updates: [
            { rujukan_id: 'rujuk-1', old_kode_tiket: 'TKT-OLD123', new_kode_tiket: 'TKT-NEW999' },
          ],
          conflicts: [],
        },
      };
    },
    pullAfterPush: null,
    storage,
    getOnline: () => online,
  });

  // Saat luring -> OFFLINE_QUEUE_PENDING, antrean tidak terhapus
  const offlineRes = await worker.syncNow();
  assert.equal(offlineRes.meta.code, 'OFFLINE_QUEUE_PENDING');
  assert.equal(worker.getState().pendingCount, 4);

  // Kembali daring -> tersinkron, companion status_gizi bersih, kode_tiket ter-update
  online = true;
  const onlineRes = await worker.syncNow();
  assert.equal(onlineRes.meta.code, 'SYNC_PUSH_COMPLETED');
  assert.equal(worker.getState().pendingCount, 0);
  assert.equal(fakeDb.sync_queue.rows.length, 0);
  assert.equal((await fakeDb.rujukan.get('rujuk-1')).kode_tiket, 'TKT-NEW999');
});

test('server 500 tidak menghapus item dari sync_queue dan retry berikutnya berhasil tanpa hilang data', async () => {
  const fakeDb = createFakeDexie();
  const storage = createKaderStorage();

  await fakeDb.sync_queue.add({
    entity_type: 'penimbangan',
    entity_uuid: 'timbang-err-1',
    payload: { penimbangan_id: 'timbang-err-1', balita_id: 'b-1', tanggal_timbang: '2026-03-10' },
  });

  let attempts = 0;
  const worker = createSyncWorker({
    dexieDb: fakeDb,
    request: async () => {
      attempts += 1;
      if (attempts === 1) {
        const err = new Error('Server error');
        err.payload = {
          meta: { success: false, http_status: 500, code: 'INTERNAL_SERVER_ERROR', message: 'Gangguan server sementara.' },
          data: null,
          errors: null,
        };
        throw err;
      }
      return {
        meta: { success: true, code: 'SYNC_PUSH_COMPLETED' },
        data: { synced_ids: ['timbang-err-1'], ticket_updates: [], conflicts: [] },
      };
    },
    pullAfterPush: null,
    storage,
    getOnline: () => true,
  });

  const firstTry = await worker.syncNow();
  assert.equal(firstTry.meta.success, false);
  assert.equal(fakeDb.sync_queue.rows.length, 1);
  assert.equal(worker.getState().pendingCount, 1);

  const secondTry = await worker.syncNow();
  assert.equal(secondTry.meta.code, 'SYNC_PUSH_COMPLETED');
  assert.equal(fakeDb.sync_queue.rows.length, 0);
  assert.equal(worker.getState().pendingCount, 0);
});

test('mutex isSyncing mencegah dua syncNow() mengirim batch bersamaan', async () => {
  const fakeDb = createFakeDexie();
  const storage = createKaderStorage();

  await fakeDb.sync_queue.add({
    entity_type: 'wali',
    entity_uuid: 'w-mutex',
    payload: { wali_id: 'w-mutex', nama: 'Wali Mutex' },
  });

  let requestCount = 0;
  const worker = createSyncWorker({
    dexieDb: fakeDb,
    request: async () => {
      requestCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 30));
      return {
        meta: { success: true, code: 'SYNC_PUSH_COMPLETED' },
        data: { synced_ids: ['w-mutex'], ticket_updates: [], conflicts: [] },
      };
    },
    pullAfterPush: null,
    storage,
    getOnline: () => true,
  });

  const [resA, resB] = await Promise.all([worker.syncNow(), worker.syncNow()]);
  assert.equal(requestCount, 1);
  const codes = [resA.meta.code, resB.meta.code].sort();
  assert.deepEqual(codes, ['SYNC_IN_PROGRESS', 'SYNC_PUSH_COMPLETED']);
});

test('buildPushChunks tidak pernah melebihi batas keras 200 item per chunk', () => {
  const items = Array.from({ length: 405 }, (_, i) => ({
    collection: 'penimbangan',
    entity_uuid: `p-${i}`,
    payload: { penimbangan_id: `p-${i}` },
  }));
  const chunks = buildPushChunks(items, 500);
  assert.equal(chunks.length, 3);
  assert.deepEqual(chunks.map((c) => c.count), [200, 200, 5]);
});

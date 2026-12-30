import { db } from '../db/dexie.js';
import {
  SYNC_QUEUE_UPDATED_EVENT,
  notifySyncQueueUpdated,
} from '../db/syncQueue.js';
import { apiRequest, createLocalMeta } from './api.js';
import {
  getStoredUser,
  isAuthenticated,
  normalizeApiError,
  syncPullForKader,
  updateStoredUserMeta,
} from './auth.js';

export const ENTITY_ORDER = [
  'wali',
  'balita',
  'persetujuan',
  'penimbangan',
  'rujukan',
];

const ENTITY_PRIORITY = new Map(
  ENTITY_ORDER.map((type, idx) => [type, idx]),
);

const ENTITY_ALIAS = {
  wali: 'wali',
  balita: 'balita',
  persetujuan: 'persetujuan',
  persetujuan_wali: 'persetujuan',
  penimbangan: 'penimbangan',
  rujukan: 'rujukan',
};

const HARD_MAX_BATCH_SIZE = 200;
const HARD_MAX_INTERVAL_MS = 60_000;

export function getConfiguredBatchSize() {
  const raw = Number(import.meta.env?.VITE_SYNC_BATCH_SIZE);
  if (Number.isFinite(raw) && raw >= 1) {
    return Math.min(Math.trunc(raw), HARD_MAX_BATCH_SIZE);
  }
  return HARD_MAX_BATCH_SIZE;
}

export function getConfiguredSyncIntervalMs() {
  const rawSeconds = Number(import.meta.env?.VITE_SYNC_INTERVAL_SECONDS);
  if (Number.isFinite(rawSeconds) && rawSeconds >= 5) {
    return Math.min(Math.trunc(rawSeconds) * 1000, HARD_MAX_INTERVAL_MS);
  }
  return 30_000;
}

function isBrowserOnline() {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function normalizeEntityCollection(entityType) {
  const key = String(entityType || '').trim().toLowerCase();
  return ENTITY_ALIAS[key] || null;
}

/**
 * Mengurutkan dan mendeduplikasi antrean pushable sesuai ketergantungan induk-anak:
 * wali -> balita -> persetujuan -> penimbangan -> rujukan.
 */
export function preparePushableQueueItems(rawRows = []) {
  const latestByKey = new Map();

  for (let i = 0; i < rawRows.length; i += 1) {
    const row = rawRows[i];
    if (!row) continue;

    const collection = normalizeEntityCollection(row.entity_type);
    if (!collection) {
      // status_gizi dihitung ulang oleh server dari penimbangan (tidak dikirim sebagai koleksi terpisah).
      continue;
    }

    const uuid = String(row.entity_uuid || '').trim();
    if (!uuid || !row.payload || typeof row.payload !== 'object') {
      continue;
    }

    const dedupKey = `${collection}:${uuid}`;
    const existing = latestByKey.get(dedupKey);
    if (!existing) {
      latestByKey.set(dedupKey, {
        collection,
        entity_uuid: uuid,
        payload: row.payload,
        created_at: String(row.created_at || ''),
        queue_id: row.queue_id ?? i,
      });
    } else {
      latestByKey.set(dedupKey, {
        ...existing,
        payload: row.payload,
        created_at: String(row.created_at || existing.created_at),
      });
    }
  }

  return Array.from(latestByKey.values()).sort((a, b) => {
    const prioA = ENTITY_PRIORITY.get(a.collection) ?? 99;
    const prioB = ENTITY_PRIORITY.get(b.collection) ?? 99;
    if (prioA !== prioB) return prioA - prioB;

    if (a.collection === 'penimbangan' && b.collection === 'penimbangan') {
      const dateCmp = String(a.payload?.tanggal_timbang || '').localeCompare(
        String(b.payload?.tanggal_timbang || ''),
      );
      if (dateCmp !== 0) return dateCmp;
    }

    const createdCmp = a.created_at.localeCompare(b.created_at);
    if (createdCmp !== 0) return createdCmp;

    return Number(a.queue_id) - Number(b.queue_id);
  });
}

/**
 * Memecah daftar item terurut ke dalam chunk berukuran <= maxBatchSize (maks 200)
 * sambil menjaga urutan ketergantungan induk-anak antar chunk.
 */
export function buildPushChunks(sortedItems = [], maxBatchSize = HARD_MAX_BATCH_SIZE) {
  const limit = Math.max(1, Math.min(Number(maxBatchSize) || HARD_MAX_BATCH_SIZE, HARD_MAX_BATCH_SIZE));
  const chunks = [];

  for (let i = 0; i < sortedItems.length; i += limit) {
    const slice = sortedItems.slice(i, i + limit);
    const payload = {
      wali: [],
      balita: [],
      persetujuan: [],
      penimbangan: [],
      rujukan: [],
    };
    const expectedUuids = [];

    for (let j = 0; j < slice.length; j += 1) {
      const item = slice[j];
      payload[item.collection].push(item.payload);
      expectedUuids.push(item.entity_uuid);
    }

    chunks.push({
      payload,
      count: slice.length,
      expectedUuids,
    });
  }

  return chunks;
}

/**
 * Menerapkan penggantian kode_tiket bentrok dari server ke store db.rujukan lokal.
 */
export async function applyTicketUpdates(ticketUpdates = [], dexieDb = db) {
  if (!Array.isArray(ticketUpdates) || ticketUpdates.length === 0) {
    return 0;
  }

  let updatedCount = 0;
  for (let i = 0; i < ticketUpdates.length; i += 1) {
    const update = ticketUpdates[i];
    if (!update || !update.rujukan_id) continue;
    const nextKode = update.new_kode_tiket || update.kode_tiket;
    if (!nextKode) continue;

    if (typeof dexieDb.rujukan.update === 'function') {
      const changed = await dexieDb.rujukan.update(update.rujukan_id, {
        kode_tiket: nextKode,
      });
      if (changed) updatedCount += 1;
    } else if (typeof dexieDb.rujukan.get === 'function' && typeof dexieDb.rujukan.put === 'function') {
      const existing = await dexieDb.rujukan.get(update.rujukan_id);
      if (existing) {
        await dexieDb.rujukan.put({ ...existing, kode_tiket: nextKode });
        updatedCount += 1;
      }
    }
  }

  return updatedCount;
}

/**
 * Menghapus item dari sync_queue HANYA jika entity_uuid termuat di data.synced_ids dari server.
 * Entri pendamping status_gizi dengan entity_uuid penimbangan yang sudah tersinkron ikut dibersihkan.
 */
async function removeConfirmedQueueItems(syncedIds = [], dexieDb = db) {
  if (!Array.isArray(syncedIds) || syncedIds.length === 0) {
    return 0;
  }

  const confirmedSet = new Set(syncedIds.map((id) => String(id)));
  const allRows = await dexieDb.sync_queue.toArray();
  const queueIdsToDelete = [];

  for (let i = 0; i < allRows.length; i += 1) {
    const row = allRows[i];
    if (!row) continue;
    const uuid = String(row.entity_uuid || '');
    if (confirmedSet.has(uuid) && row.queue_id !== undefined && row.queue_id !== null) {
      queueIdsToDelete.push(row.queue_id);
    }
  }

  if (queueIdsToDelete.length === 0) {
    return 0;
  }

  if (typeof dexieDb.sync_queue.bulkDelete === 'function') {
    await dexieDb.sync_queue.bulkDelete(queueIdsToDelete);
  } else {
    for (let i = 0; i < queueIdsToDelete.length; i += 1) {
      await dexieDb.sync_queue.delete(queueIdsToDelete[i]);
    }
  }

  return queueIdsToDelete.length;
}

export async function getPendingSyncItems(dexieDb = db) {
  const rawRows = await dexieDb.sync_queue.toArray();
  return preparePushableQueueItems(rawRows);
}

/**
 * Membuat instance worker sinkronisasi otomatis dengan mutex isSyncing,
 * chunking <= 200 item, dan event listener online + interval <= 60 detik.
 */
export function createSyncWorker({
  dexieDb = db,
  request = apiRequest,
  pullAfterPush = syncPullForKader,
  storage,
  maxBatchSize = getConfiguredBatchSize(),
  intervalMs = getConfiguredSyncIntervalMs(),
  getOnline = isBrowserOnline,
} = {}) {
  let isSyncing = false;
  let intervalId = null;
  let started = false;
  const listeners = new Set();

  let state = {
    isOnline: getOnline(),
    isSyncing: false,
    pendingCount: 0,
    lastSyncedAt: getStoredUser(storage)?.last_synced_at || null,
    lastResult: null,
    lastStats: {
      pushed: 0,
      batches: 0,
      ticketUpdates: 0,
      conflicts: 0,
      failed: 0,
    },
  };

  function emitState() {
    const snapshot = {
      ...state,
      lastStats: { ...state.lastStats },
    };
    listeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch {
        // Abaikan error listener UI agar worker tetap berjalan stabil.
      }
    });
  }

  function setState(patch) {
    state = { ...state, ...patch };
    emitState();
  }

  async function refreshState() {
    const online = getOnline();
    const user = getStoredUser(storage);
    let pendingCount = 0;
    try {
      const items = await getPendingSyncItems(dexieDb);
      pendingCount = items.length;
    } catch {
      pendingCount = 0;
    }

    const nextResult =
      pendingCount > 0 && !online
        ? createLocalMeta({
            success: true,
            level: 'warning',
            code: 'OFFLINE_QUEUE_PENDING',
            message: `${pendingCount} data menunggu sinkronisasi saat perangkat kembali daring.`,
            data: { pending_count: pendingCount },
          })
        : state.lastResult;

    setState({
      isOnline: online,
      pendingCount,
      lastSyncedAt: user?.last_synced_at || state.lastSyncedAt,
      lastResult: nextResult,
    });

    return getState();
  }

  function getState() {
    return {
      ...state,
      lastStats: { ...state.lastStats },
    };
  }

  function subscribe(listener) {
    listeners.add(listener);
    listener(getState());
    return () => {
      listeners.delete(listener);
    };
  }

  async function syncNow({ trigger = 'manual', pullWhenEmpty = false } = {}) {
    // Mutex diset sinkron sebelum await pertama agar event online ganda tidak memicu race condition.
    if (isSyncing) {
      return createLocalMeta({
        success: true,
        level: 'info',
        code: 'SYNC_IN_PROGRESS',
        message: 'Sinkronisasi sedang berlangsung. Mohon tunggu sebentar.',
        data: { pending_count: state.pendingCount },
      });
    }

    isSyncing = true;

    let totalSyncedIds = 0;
    let totalBatches = 0;
    let totalTicketUpdates = 0;
    const allConflicts = [];

    try {
      const online = getOnline();
      const pendingItems = await getPendingSyncItems(dexieDb);
      const pendingCount = pendingItems.length;

      if (!online) {
        const meta = createLocalMeta({
          success: true,
          level: 'warning',
          code: pendingCount > 0 ? 'OFFLINE_QUEUE_PENDING' : 'NETWORK_OFFLINE',
          message:
            pendingCount > 0
              ? `Mode luring: ${pendingCount} data tetap aman di perangkat dan akan tersinkron otomatis saat daring.`
              : 'Perangkat sedang luring. Sinkronisasi akan berjalan saat sinyal kembali tersedia.',
          data: { pending_count: pendingCount },
        });
        setState({
          isOnline: false,
          isSyncing: false,
          pendingCount,
          lastResult: meta,
        });
        return meta;
      }

      const user = getStoredUser(storage);
      if (!isAuthenticated(storage) || user?.peran !== 'kader') {
        setState({ isSyncing: false, pendingCount });
        return createLocalMeta({
          success: false,
          level: 'warning',
          code: 'SYNC_UNAUTHENTICATED',
          message: 'Sinkronisasi antrean hanya tersedia untuk akun kader aktif.',
        });
      }

      if (pendingCount === 0 && !pullWhenEmpty) {
        const meta = createLocalMeta({
          success: true,
          level: 'info',
          code: 'SYNC_IDLE',
          message: 'Semua data posyandu sudah tersinkron.',
          data: { pending_count: 0 },
        });
        setState({
          isOnline: true,
          isSyncing: false,
          pendingCount: 0,
          lastResult: meta,
        });
        return meta;
      }

      setState({ isOnline: true, isSyncing: true, pendingCount });

      if (pendingCount > 0) {
        const chunks = buildPushChunks(pendingItems, maxBatchSize);

        for (let idx = 0; idx < chunks.length; idx += 1) {
          const chunk = chunks[idx];
          const response = await request('/sync/push', {
            method: 'POST',
            body: JSON.stringify(chunk.payload),
          });

          const responseData = response?.data || {};
          const syncedIds = Array.isArray(responseData.synced_ids)
            ? responseData.synced_ids
            : [];
          const ticketUpdates = Array.isArray(responseData.ticket_updates)
            ? responseData.ticket_updates
            : [];
          const conflicts = Array.isArray(responseData.conflicts)
            ? responseData.conflicts
            : [];

          // Hapus HANYA item yang UUID-nya dikonfirmasi di data.synced_ids.
          await removeConfirmedQueueItems(syncedIds, dexieDb);

          if (ticketUpdates.length > 0) {
            totalTicketUpdates += await applyTicketUpdates(
              ticketUpdates,
              dexieDb,
            );
          }

          if (conflicts.length > 0) {
            allConflicts.push(...conflicts);
          }

          totalSyncedIds += syncedIds.length;
          totalBatches += 1;

          const remainingAfterChunk = (await getPendingSyncItems(dexieDb))
            .length;
          setState({ pendingCount: remainingAfterChunk });
        }
      }

      const remainingItems = await getPendingSyncItems(dexieDb);
      const remainingCount = remainingItems.length;
      const syncedAt = new Date().toISOString();

      // Best-effort refresh snapshot dari server bila antrean sudah bersih atau diminta pullWhenEmpty.
      if (
        typeof pullAfterPush === 'function' &&
        (remainingCount === 0 || pullWhenEmpty)
      ) {
        try {
          await pullAfterPush({ request, dexieDb, storage });
        } catch {
          // Pull gagal tidak boleh membatalkan status push yang sudah berhasil.
        }
      }

      updateStoredUserMeta({ last_synced_at: syncedAt }, storage);

      if (dexieDb === db) {
        notifySyncQueueUpdated();
      }

      const resultMeta =
        pendingCount === 0
          ? createLocalMeta({
              success: true,
              level: 'success',
              code: 'SYNC_PULL_SUCCESS',
              message:
                'Data posyandu dan standar antropometri berhasil diperbarui.',
              data: {
                pending_count: remainingCount,
                synced_at: syncedAt,
              },
            })
          : remainingCount > 0
            ? createLocalMeta({
                success: true,
                level: 'warning',
                code: 'OFFLINE_QUEUE_PENDING',
                message: `${totalSyncedIds} item tersinkron, masih ada ${remainingCount} item menunggu di antrean.`,
                data: {
                  synced_count: totalSyncedIds,
                  pending_count: remainingCount,
                  batches: totalBatches,
                  ticket_updates: totalTicketUpdates,
                  conflicts: allConflicts,
                  synced_at: syncedAt,
                },
              })
            : createLocalMeta({
                success: true,
                level: 'success',
                code: 'SYNC_PUSH_COMPLETED',
                message:
                  totalTicketUpdates > 0
                    ? `Sinkronisasi selesai (${totalSyncedIds} item, ${totalTicketUpdates} kode tiket diperbarui).`
                    : `Sinkronisasi selesai (${totalSyncedIds} item berhasil dikirim tanpa duplikasi).`,
                data: {
                  synced_count: totalSyncedIds,
                  pending_count: 0,
                  batches: totalBatches,
                  ticket_updates: totalTicketUpdates,
                  conflicts: allConflicts,
                  synced_at: syncedAt,
                  trigger,
                },
              });

      setState({
        isOnline: getOnline(),
        isSyncing: false,
        pendingCount: remainingCount,
        lastSyncedAt: syncedAt,
        lastResult: resultMeta,
        lastStats: {
          pushed: totalSyncedIds,
          batches: totalBatches,
          ticketUpdates: totalTicketUpdates,
          conflicts: allConflicts.length,
          failed: remainingCount,
        },
      });

      return resultMeta;
    } catch (err) {
      // Server 500 / jaringan putus: item yang belum terkonfirmasi TETAP AMAN di sync_queue.
      const remainingCount = (await getPendingSyncItems(dexieDb)).length;
      const errorEnvelope = normalizeApiError(err);
      const wrappedError = {
        ...errorEnvelope,
        meta: {
          ...errorEnvelope.meta,
          message:
            remainingCount > 0
              ? `${errorEnvelope.meta.message} (${remainingCount} item tetap aman di antrean lokal.)`
              : errorEnvelope.meta.message,
        },
        data: {
          synced_count: totalSyncedIds,
          pending_count: remainingCount,
          batches: totalBatches,
        },
      };

      setState({
        isOnline: getOnline(),
        isSyncing: false,
        pendingCount: remainingCount,
        lastResult: wrappedError,
        lastStats: {
          pushed: totalSyncedIds,
          batches: totalBatches,
          ticketUpdates: totalTicketUpdates,
          conflicts: allConflicts.length,
          failed: remainingCount,
        },
      });

      return wrappedError;
    } finally {
      isSyncing = false;
    }
  }

  function handleOnline() {
    setState({ isOnline: true });
    syncNow({ trigger: 'online' });
  }

  function handleOffline() {
    refreshState();
  }

  function handleQueueUpdated() {
    refreshState();
  }

  function handleVisibilityChange() {
    if (
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible' &&
      getOnline()
    ) {
      syncNow({ trigger: 'visibility' });
    }
  }

  function start() {
    if (started) return stop;
    started = true;

    refreshState();

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      window.addEventListener(SYNC_QUEUE_UPDATED_EVENT, handleQueueUpdated);
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    const safeInterval = Math.min(
      Math.max(Number(intervalMs) || 30_000, 1000),
      HARD_MAX_INTERVAL_MS,
    );

    intervalId = setInterval(() => {
      if (getOnline() && !isSyncing) {
        syncNow({ trigger: 'interval' });
      }
    }, safeInterval);

    // Jalankan satu kali segera bila sudah daring dan ada antrean tertunda.
    if (getOnline()) {
      syncNow({ trigger: 'startup' });
    }

    return stop;
  }

  function stop() {
    if (!started) return;
    started = false;

    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }

    if (typeof window !== 'undefined') {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(SYNC_QUEUE_UPDATED_EVENT, handleQueueUpdated);
    }

    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
  }

  return {
    getState,
    refreshState,
    subscribe,
    syncNow,
    start,
    stop,
  };
}

const defaultSyncWorker = createSyncWorker();

export const syncNow = (options) => defaultSyncWorker.syncNow(options);
export const startAutoSyncWorker = () => defaultSyncWorker.start();
export const stopAutoSyncWorker = () => defaultSyncWorker.stop();
export const subscribeSyncState = (listener) =>
  defaultSyncWorker.subscribe(listener);
export const refreshSyncState = () => defaultSyncWorker.refreshState();
export const getSyncState = () => defaultSyncWorker.getState();

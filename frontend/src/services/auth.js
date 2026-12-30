import { db } from '../db/dexie.js';
import { apiRequest, createLocalMeta } from './api.js';

export const TOKEN_STORAGE_KEY = 'cakap_token';
export const USER_STORAGE_KEY = 'cakap_user';

function resolveStorage(storage) {
  if (storage) return storage;
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return null;
}

function isBrowserOnline() {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

/**
 * Menentukan rute beranda bawaan berdasarkan peran akun (kader / bidan).
 */
export function getDefaultRouteByRole(peran) {
  if (peran === 'kader') return '/kader/timbang';
  if (peran === 'bidan') return '/bidan/rujukan';
  return '/login';
}

export function getStoredToken(storage) {
  const store = resolveStorage(storage);
  if (!store) return null;
  const token = store.getItem(TOKEN_STORAGE_KEY);
  return token && token.trim() !== '' ? token : null;
}

export function getStoredUser(storage) {
  const store = resolveStorage(storage);
  if (!store) return null;
  const raw = store.getItem(USER_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Memeriksa sesi lokal tanpa memblokir akses saat navigator.onLine === false.
 */
export function isAuthenticated(storage) {
  const token = getStoredToken(storage);
  const user = getStoredUser(storage);
  return Boolean(token && user && user.peran);
}

/**
 * Menyimpan sesi login (cakap_token & cakap_user ter-sanitasi tanpa sandi/NIK).
 */
export function saveSession({ token, user, expiresInMinutes = 720 }, storage) {
  const store = resolveStorage(storage);
  if (!store) return null;

  const sanitizedUser = {
    pengguna_id: user?.pengguna_id ?? null,
    username: user?.username ?? '',
    nama: user?.nama ?? '',
    peran: user?.peran ?? '',
    posyandu_id: user?.posyandu_id ?? null,
    expires_in_minutes: expiresInMinutes,
    logged_in_at: new Date().toISOString(),
    last_synced_at: user?.last_synced_at ?? null,
  };

  store.setItem(TOKEN_STORAGE_KEY, String(token || ''));
  store.setItem(USER_STORAGE_KEY, JSON.stringify(sanitizedUser));
  return sanitizedUser;
}

export function updateStoredUserMeta(patch, storage) {
  const store = resolveStorage(storage);
  const current = getStoredUser(store);
  if (!store || !current) return null;
  const next = { ...current, ...patch };
  store.setItem(USER_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function clearSession(storage) {
  const store = resolveStorage(storage);
  if (!store) return;
  store.removeItem(TOKEN_STORAGE_KEY);
  store.removeItem(USER_STORAGE_KEY);
}

/**
 * Menormalkan error dari apiRequest atau jaringan luring ke envelope { meta, data, errors }
 * agar dapat langsung dirender oleh AlertBanner.
 */
export function normalizeApiError(err) {
  if (err?.payload?.meta) {
    return {
      meta: {
        level: 'error',
        ...err.payload.meta,
        success: false,
      },
      data: null,
      errors: err.payload.errors || err.errors || null,
    };
  }

  if (err?.meta) {
    return {
      meta: {
        level: 'error',
        ...err.meta,
        success: false,
      },
      data: null,
      errors: err.errors || null,
    };
  }

  if (!isBrowserOnline() || err?.name === 'TypeError') {
    return createLocalMeta({
      success: false,
      level: 'warning',
      code: 'NETWORK_OFFLINE',
      message:
        'Tidak dapat menjangkau server. Periksa koneksi internet Anda lalu coba kembali.',
    });
  }

  return createLocalMeta({
    success: false,
    level: 'error',
    code: err?.code || 'REQUEST_FAILED',
    message: err?.message || 'Terjadi kesalahan saat memproses permintaan.',
  });
}

function sanitizeWaliRow(row) {
  return {
    wali_id: row.wali_id,
    nama: row.nama,
    telepon: row.telepon ?? null,
    hubungan: row.hubungan ?? null,
  };
}

/**
 * Menyimpan hasil GET /api/sync/pull ke IndexedDB (dexie) secara aman.
 * Menjamin 0 NIK tersimpan di klien dan tidak menghapus data antrean luring yang belum tersinkron.
 */
export async function cachePullPayloadToDexie(pullData = {}, dexieDb = db) {
  const waliRows = Array.isArray(pullData.wali)
    ? pullData.wali.map(sanitizeWaliRow)
    : [];
  const balitaRows = Array.isArray(pullData.balita) ? pullData.balita : [];
  const persetujuanRows = Array.isArray(pullData.persetujuan_wali)
    ? pullData.persetujuan_wali
    : [];
  const penimbanganRows = Array.isArray(pullData.penimbangan)
    ? pullData.penimbangan
    : [];
  const statusGiziRows = Array.isArray(pullData.status_gizi)
    ? pullData.status_gizi
    : [];
  const rujukanRows = Array.isArray(pullData.rujukan) ? pullData.rujukan : [];
  const standarRows = Array.isArray(pullData.standar_antropometri)
    ? pullData.standar_antropometri
    : [];

  const pendingQueueCount = await dexieDb.sync_queue.count();
  const tables = [
    dexieDb.wali,
    dexieDb.balita,
    dexieDb.persetujuan_wali,
    dexieDb.penimbangan,
    dexieDb.status_gizi,
    dexieDb.rujukan,
    dexieDb.standar_antropometri,
  ];

  await dexieDb.transaction('rw', tables, async () => {
    if (pendingQueueCount === 0) {
      await Promise.all([
        dexieDb.wali.clear(),
        dexieDb.balita.clear(),
        dexieDb.persetujuan_wali.clear(),
        dexieDb.penimbangan.clear(),
        dexieDb.status_gizi.clear(),
        dexieDb.rujukan.clear(),
      ]);
    }

    if (standarRows.length > 0) {
      await dexieDb.standar_antropometri.clear();
      await dexieDb.standar_antropometri.bulkPut(standarRows);
    }

    if (waliRows.length > 0) await dexieDb.wali.bulkPut(waliRows);
    if (balitaRows.length > 0) await dexieDb.balita.bulkPut(balitaRows);
    if (persetujuanRows.length > 0) {
      await dexieDb.persetujuan_wali.bulkPut(persetujuanRows);
    }
    if (penimbanganRows.length > 0) {
      await dexieDb.penimbangan.bulkPut(penimbanganRows);
    }
    if (statusGiziRows.length > 0) {
      await dexieDb.status_gizi.bulkPut(statusGiziRows);
    }
    if (rujukanRows.length > 0) await dexieDb.rujukan.bulkPut(rujukanRows);
  });

  return {
    wali: waliRows.length,
    balita: balitaRows.length,
    persetujuan_wali: persetujuanRows.length,
    penimbangan: penimbanganRows.length,
    status_gizi: statusGiziRows.length,
    rujukan: rujukanRows.length,
    standar_antropometri: standarRows.length,
  };
}

/**
 * Memicu GET /api/sync/pull untuk peran kader dan mengisi IndexedDB.
 */
export async function syncPullForKader({
  request = apiRequest,
  dexieDb = db,
  storage,
} = {}) {
  const response = await request('/sync/pull', { method: 'GET' });
  const counts = await cachePullPayloadToDexie(response?.data || {}, dexieDb);
  const syncedAt = response?.data?.synced_at || new Date().toISOString();

  updateStoredUserMeta(
    {
      last_synced_at: syncedAt,
      posyandu_nama: response?.data?.posyandu?.nama || null,
    },
    storage,
  );

  if (counts.standar_antropometri === 0) {
    return createLocalMeta({
      success: true,
      level: 'warning',
      code: 'STANDAR_CACHE_EMPTY',
      message:
        'Tabel standar antropometri belum tersedia di cache lokal. Hubungkan internet dan sinkronkan ulang.',
      data: { counts, synced_at: syncedAt },
    });
  }

  return createLocalMeta({
    success: true,
    level: 'success',
    code: response?.meta?.code || 'SYNC_PULL_SUCCESS',
    message:
      response?.meta?.message ||
      'Data posyandu dan standar antropometri berhasil disimpan ke perangkat.',
    data: { counts, synced_at: syncedAt },
  });
}

/**
 * Memeriksa apakah cache standar_antropometri di IndexedDB sudah terisi.
 * Mengembalikan STANDAR_CACHE_EMPTY (level: warning) bila kosong.
 */
export async function checkStandarCacheStatus(dexieDb = db) {
  try {
    const count = await dexieDb.standar_antropometri.count();
    if (count === 0) {
      return createLocalMeta({
        success: true,
        level: 'warning',
        code: 'STANDAR_CACHE_EMPTY',
        message:
          'Cache tabel standar antropometri Permenkes 2/2020 kosong. Hubungkan internet lalu tekan Sinkronkan agar kalkulasi Z-score luring aktif.',
        data: { standar_antropometri: 0 },
      });
    }

    return createLocalMeta({
      success: true,
      level: 'info',
      code: 'STANDAR_CACHE_READY',
      message: `Cache standar antropometri siap (${count} baris Permenkes 2/2020).`,
      data: { standar_antropometri: count },
    });
  } catch {
    return createLocalMeta({
      success: true,
      level: 'warning',
      code: 'STANDAR_CACHE_EMPTY',
      message:
        'Tidak dapat membaca cache standar antropometri dari IndexedDB perangkat.',
      data: { standar_antropometri: 0 },
    });
  }
}

/**
 * Mengambil ringkasan jumlah rekaman pada seluruh store lokal IndexedDB.
 */
export async function getLocalCacheSummary(dexieDb = db) {
  const [
    standar_antropometri,
    balita,
    wali,
    penimbangan,
    status_gizi,
    rujukan,
    sync_queue,
  ] = await Promise.all([
    dexieDb.standar_antropometri.count(),
    dexieDb.balita.count(),
    dexieDb.wali.count(),
    dexieDb.penimbangan.count(),
    dexieDb.status_gizi.count(),
    dexieDb.rujukan.count(),
    dexieDb.sync_queue.count(),
  ]);

  return {
    standar_antropometri,
    balita,
    wali,
    penimbangan,
    status_gizi,
    rujukan,
    sync_queue,
  };
}

/**
 * Autentikasi username + password ke POST /api/auth/login, simpan sesi lokal,
 * dan otomatis memicu GET /api/sync/pull bila peran adalah kader.
 */
export async function loginWithCredentials(
  { username, password },
  { request = apiRequest, dexieDb = db, storage } = {},
) {
  const authResponse = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      username: String(username || '').trim(),
      password: String(password || ''),
    }),
  });

  const token = authResponse?.data?.token;
  const rawUser = authResponse?.data?.user;
  const expiresInMinutes = authResponse?.data?.expires_in_minutes ?? 720;

  const user = saveSession(
    { token, user: rawUser, expiresInMinutes },
    storage,
  );

  let syncResult = null;
  if (user?.peran === 'kader') {
    try {
      syncResult = await syncPullForKader({ request, dexieDb, storage });
    } catch (syncError) {
      const cacheStatus = await checkStandarCacheStatus(dexieDb);
      syncResult =
        cacheStatus.meta.code === 'STANDAR_CACHE_EMPTY'
          ? cacheStatus
          : createLocalMeta({
              success: true,
              level: 'warning',
              code: syncError?.code || 'SYNC_PULL_DEFERRED',
              message:
                syncError?.message ||
                'Sinkronisasi awal tertunda; menggunakan cache lokal yang tersedia.',
            });
    }
  }

  return {
    authResponse,
    syncResult,
    user: getStoredUser(storage) || user,
    redirectTo: getDefaultRouteByRole(user?.peran),
  };
}

/**
 * Mengakhiri sesi lokal (serta mencabut token Sanctum di server bila sedang daring).
 */
export async function logoutSession({ request = apiRequest, storage } = {}) {
  const token = getStoredToken(storage);

  if (token && isBrowserOnline()) {
    try {
      await request('/auth/logout', { method: 'POST' });
    } catch {
      // Tetap lanjutkan pembersihan sesi lokal meski server tidak terjangkau / token sudah kedaluwarsa.
    }
  }

  clearSession(storage);

  return createLocalMeta({
    success: true,
    level: 'info',
    code: 'AUTH_LOGOUT_SUCCESS',
    message: 'Sesi Anda berhasil diakhiri.',
  });
}

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  TOKEN_STORAGE_KEY,
  USER_STORAGE_KEY,
  cachePullPayloadToDexie,
  checkStandarCacheStatus,
  clearSession,
  getDefaultRouteByRole,
  getStoredToken,
  getStoredUser,
  isAuthenticated,
  loginWithCredentials,
  logoutSession,
  normalizeApiError,
} from './auth.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function createFakeDexie() {
  const makeTable = () => {
    const rows = [];
    return {
      rows,
      async count() {
        return rows.length;
      },
      async clear() {
        rows.length = 0;
      },
      async bulkPut(items) {
        rows.push(...items);
      },
    };
  };

  return {
    wali: makeTable(),
    balita: makeTable(),
    persetujuan_wali: makeTable(),
    penimbangan: makeTable(),
    status_gizi: makeTable(),
    rujukan: makeTable(),
    standar_antropometri: makeTable(),
    sync_queue: makeTable(),
    async transaction(_mode, _tables, fn) {
      return fn();
    },
  };
}

test('getDefaultRouteByRole memetakan peran kader dan bidan secara tepat', () => {
  assert.equal(getDefaultRouteByRole('kader'), '/kader/timbang');
  assert.equal(getDefaultRouteByRole('bidan'), '/bidan/rujukan');
  assert.equal(getDefaultRouteByRole('unknown'), '/login');
});

test('login kader menyimpan sesi lokal, memicu GET /api/sync/pull, dan mengisi IndexedDB tanpa NIK', async () => {
  const storage = createMemoryStorage();
  const fakeDb = createFakeDexie();
  const calledPaths = [];

  const mockRequest = async (path, options) => {
    calledPaths.push(`${options.method} ${path}`);
    if (path === '/auth/login') {
      return {
        meta: {
          success: true,
          http_status: 200,
          code: 'AUTH_LOGIN_SUCCESS',
          message: 'Berhasil masuk ke sistem CAKAP.',
        },
        data: {
          token: 'sanctum-token-demo',
          token_type: 'Bearer',
          expires_in_minutes: 720,
          user: {
            pengguna_id: 2,
            username: 'kader01',
            nama: 'Kader Melati Demo',
            peran: 'kader',
            posyandu_id: 1,
          },
        },
        errors: null,
      };
    }

    if (path === '/sync/pull') {
      return {
        meta: {
          success: true,
          http_status: 200,
          code: 'SYNC_PULL_SUCCESS',
          message: 'Data posyandu dan standar antropometri berhasil disinkronkan.',
        },
        data: {
          posyandu: { posyandu_id: 1, nama: 'Posyandu Melati 01' },
          synced_at: '2026-12-30T03:00:00Z',
          wali: [
            {
              wali_id: 'w-1',
              nama: 'Wali Demo',
              telepon: '081200000001',
              hubungan: 'Ibu',
              nik_terenkripsi: 'SHOULD_BE_STRIPPED',
            },
          ],
          balita: [{ balita_id: 'b-1', posyandu_id: 1, wali_id: 'w-1', nama: 'Balita Demo' }],
          persetujuan_wali: [{ persetujuan_id: 'p-1', balita_id: 'b-1', wali_id: 'w-1' }],
          penimbangan: [{ penimbangan_id: 't-1', balita_id: 'b-1', tanggal_timbang: '2026-12-10' }],
          status_gizi: [{ penimbangan_id: 't-1', perlu_rujukan: false }],
          rujukan: [],
          standar_antropometri: [
            { standar_id: 1, indeks: 'BB_U', jenis_kelamin: 'L', nilai_acuan: 12, median: 9.6 },
          ],
        },
        errors: null,
      };
    }

    throw new Error(`Unexpected path: ${path}`);
  };

  const result = await loginWithCredentials(
    { username: 'kader01', password: 'Password123!' },
    { request: mockRequest, dexieDb: fakeDb, storage },
  );

  assert.deepEqual(calledPaths, ['POST /auth/login', 'GET /sync/pull']);
  assert.equal(result.redirectTo, '/kader/timbang');
  assert.equal(getStoredToken(storage), 'sanctum-token-demo');
  assert.equal(getStoredUser(storage).username, 'kader01');
  assert.equal(isAuthenticated(storage), true);

  assert.equal(fakeDb.standar_antropometri.rows.length, 1);
  assert.equal(fakeDb.balita.rows.length, 1);
  assert.equal(fakeDb.wali.rows.length, 1);
  assert.equal(fakeDb.penimbangan.rows.length, 1);
  assert.equal('nik_terenkripsi' in fakeDb.wali.rows[0], false);
  assert.equal(result.syncResult.meta.code, 'SYNC_PULL_SUCCESS');
});

test('login bidan tidak memanggil /sync/pull dan mengarahkan ke /bidan/rujukan', async () => {
  const storage = createMemoryStorage();
  const fakeDb = createFakeDexie();
  const calledPaths = [];

  const mockRequest = async (path, options) => {
    calledPaths.push(`${options.method} ${path}`);
    return {
      meta: {
        success: true,
        http_status: 200,
        code: 'AUTH_LOGIN_SUCCESS',
        message: 'Berhasil masuk ke sistem CAKAP.',
      },
      data: {
        token: 'bidan-token-demo',
        user: {
          pengguna_id: 1,
          username: 'bidan01',
          nama: 'Bidan Pembina Demo',
          peran: 'bidan',
          posyandu_id: null,
        },
      },
      errors: null,
    };
  };

  const result = await loginWithCredentials(
    { username: 'bidan01', password: 'Password123!' },
    { request: mockRequest, dexieDb: fakeDb, storage },
  );

  assert.deepEqual(calledPaths, ['POST /auth/login']);
  assert.equal(result.redirectTo, '/bidan/rujukan');
  assert.equal(result.syncResult, null);
});

test('checkStandarCacheStatus mengembalikan STANDAR_CACHE_EMPTY (level warning) bila kosong', async () => {
  const fakeDb = createFakeDexie();
  const emptyStatus = await checkStandarCacheStatus(fakeDb);
  assert.equal(emptyStatus.meta.level, 'warning');
  assert.equal(emptyStatus.meta.code, 'STANDAR_CACHE_EMPTY');

  await cachePullPayloadToDexie(
    {
      standar_antropometri: [
        { standar_id: 1, indeks: 'BB_U', jenis_kelamin: 'L', nilai_acuan: 0, median: 3.3 },
      ],
    },
    fakeDb,
  );
  const readyStatus = await checkStandarCacheStatus(fakeDb);
  assert.equal(readyStatus.meta.code, 'STANDAR_CACHE_READY');
});

test('normalizeApiError mempertahankan meta baku 401 dan 429 dari backend untuk AlertBanner', () => {
  const err401 = new Error('Username atau kata sandi salah.');
  err401.payload = {
    meta: {
      success: false,
      http_status: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'Username atau kata sandi salah, atau akun Anda sedang dinonaktifkan.',
    },
    data: null,
    errors: null,
  };

  const normalized401 = normalizeApiError(err401);
  assert.equal(normalized401.meta.success, false);
  assert.equal(normalized401.meta.http_status, 401);
  assert.equal(normalized401.meta.code, 'INVALID_CREDENTIALS');
  assert.match(normalized401.meta.message, /Username atau kata sandi salah/);

  const err429 = new Error('Terlalu banyak percobaan masuk gagal.');
  err429.payload = {
    meta: {
      success: false,
      http_status: 429,
      code: 'LOGIN_RATE_LIMITED',
      message: 'Terlalu banyak percobaan masuk gagal. Silakan coba kembali dalam 15 menit.',
    },
    data: null,
    errors: null,
  };

  const normalized429 = normalizeApiError(err429);
  assert.equal(normalized429.meta.http_status, 429);
  assert.equal(normalized429.meta.code, 'LOGIN_RATE_LIMITED');
});

test('logoutSession membersihkan cakap_token dan cakap_user bahkan saat API logout gagal', async () => {
  const storage = createMemoryStorage();
  storage.setItem(TOKEN_STORAGE_KEY, 'abc');
  storage.setItem(USER_STORAGE_KEY, JSON.stringify({ username: 'kader01', peran: 'kader' }));

  const res = await logoutSession({
    request: async () => {
      throw new TypeError('Failed to fetch');
    },
    storage,
  });

  assert.equal(res.meta.code, 'AUTH_LOGOUT_SUCCESS');
  assert.equal(getStoredToken(storage), null);
  assert.equal(getStoredUser(storage), null);
  assert.equal(isAuthenticated(storage), false);

  clearSession(storage);
});

export const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL || 'http://localhost:8000/api';

/**
 * Pembungkus status lokal (aksi offline IndexedDB atau peringatan lunak UI)
 * agar formatnya seragam { meta, data, errors } dengan respons API backend.
 */
export function createLocalMeta({
  success = true,
  level = 'info',
  code,
  message,
  data = null,
  errors = null,
  extraMeta = {},
}) {
  return {
    meta: {
      success,
      http_status: success ? 200 : 422,
      level,
      code,
      message,
      timestamp: new Date().toISOString(),
      ...extraMeta,
    },
    data,
    errors,
  };
}

/**
 * Pembungkus fetch dengan header JSON, Bearer token Sanctum, dan parsing envelope { meta, data, errors }.
 */
export async function apiRequest(path, options = {}) {
  const token = localStorage.getItem('cakap_token');
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload?.meta?.success === false) {
    const error = new Error(
      payload?.meta?.message || payload?.message || `HTTP ${response.status}`,
    );
    error.status = response.status;
    error.code = payload?.meta?.code || 'HTTP_ERROR';
    error.meta = payload?.meta || null;
    error.errors = payload?.errors || null;
    error.payload = payload;
    throw error;
  }

  return payload;
}

/**
 * Memeriksa status konektivitas backend Laravel (/api/health).
 */
export async function checkApiHealth() {
  return apiRequest('/health', { method: 'GET' });
}

/**
 * Mengambil daftar tiket rujukan dalam cakupan posyandu kader/bidan binaan.
 */
export async function fetchRujukanList(params = {}) {
  const search = new URLSearchParams();
  if (params.status) search.set('status', String(params.status));
  if (params.kode_tiket) search.set('kode_tiket', String(params.kode_tiket));
  if (params.tertunda_only) search.set('tertunda_only', '1');
  const qs = search.toString() ? `?${search.toString()}` : '';
  return apiRequest(`/rujukan${qs}`, { method: 'GET' });
}

/**
 * Menyimpan tindak lanjut & perubahan status rujukan (khusus bidan pembina).
 */
export async function submitTindakLanjut(rujukanId, { status, catatan }) {
  return apiRequest(
    `/rujukan/${encodeURIComponent(rujukanId)}/tindak-lanjut`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status, catatan }),
    },
  );
}

/**
 * Meminta kode OTP 6 digit simulasi untuk Portal KMS Ibu (publik, anti-enumerasi).
 */
export async function requestIbuOtp(telepon) {
  return apiRequest('/ibu/otp/request', {
    method: 'POST',
    body: JSON.stringify({ telepon }),
  });
}

/**
 * Memverifikasi kode OTP 6 digit dan mengambil ringkasan & kurva KMS anak milik wali.
 */
export async function verifyIbuOtp(telepon, otp) {
  return apiRequest('/ibu/otp/verify', {
    method: 'POST',
    body: JSON.stringify({ telepon, otp }),
  });
}

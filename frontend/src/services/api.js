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

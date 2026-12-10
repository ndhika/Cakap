export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';

/**
 * Pembungkus fetch dengan header JSON dan Bearer token Sanctum opsional.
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
  if (!response.ok) {
    const error = new Error(payload.message || `HTTP ${response.status}`);
    error.status = response.status;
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

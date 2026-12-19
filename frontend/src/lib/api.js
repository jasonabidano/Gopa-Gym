// Klien HTTP untuk backend Gopa Gym (REST, prefix /api/v1).
// Alamat diatur lewat VITE_API_URL. Kalau kosong, aplikasi tetap memakai data lokal
// (src/lib/localData.js), jadi file ini aman dibiarkan tidak terpakai.
//
// Format respons backend:
//   { status: 'success', message?, data? }  -> berhasil
//   { status: 'fail' | 'error', message }   -> gagal (4xx / 5xx)
import { config } from './config';
import { saveSession } from './localData';

const AUTH_STORAGE_KEY = 'gopa-gym-frontend:auth-v1';

export class ApiError extends Error {
  constructor(message, status = 0, payload = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

export const isApiConfigured = () => Boolean(config.apiUrl);

// Disimpan di sessionStorage kayak sesi, biar token ikut hilang pas tab ditutup
export const tokenStore = {
  get() {
    try {
      return sessionStorage.getItem(AUTH_STORAGE_KEY);
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      sessionStorage.setItem(AUTH_STORAGE_KEY, token);
    } catch {
      // abaikan: penyimpanan penuh atau diblokir
    }
  },
  clear() {
    try {
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // abaikan
    }
  },
};

export async function request(path, { method = 'GET', body, query, signal } = {}) {
  if (!isApiConfigured()) {
    throw new ApiError('Alamat backend belum diisi. Set VITE_API_URL di .env.local.');
  }

  const qs = query
    ? `?${new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null))}`
    : '';
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${config.apiUrl}/api/v1${path}${qs}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError('Tidak bisa terhubung ke server. Periksa koneksi atau alamat backend.');
  }

  let payload = null;
  try {
    payload = await res.json();
  } catch {
    // respons tanpa body JSON
  }

  if (!res.ok || payload?.status !== 'success') {
    // Salah password juga 401, jadi yang dibalikin ke halaman login cuma request selain login
    if (res.status === 401 && path !== '/auth/login') {
      tokenStore.clear();
      saveSession(null);
      window.location.assign('/login');
    }
    throw new ApiError(payload?.message || `Permintaan gagal (${res.status}).`, res.status, payload);
  }
  return payload.data ?? null;
}

// Endpoint yang sudah ada di backend saat ini.
export const api = {
  health: () => request('/health'),

  auth: {
    login: (body) => request('/auth/login', { method: 'POST', body }),
  },

  // Khusus akun member: data diri, riwayat membership, check-in terakhir, dan ganti password.
  me: {
    get: () => request('/me'),
    changePass: (body) => request('/me/password', { method: 'PUT', body }),
  },

  packages: {
    // activeOnly=true untuk dropdown pilih paket
    list: async ({ activeOnly = false, signal } = {}) =>
      (await request('/packages', { query: activeOnly ? { active: 'true' } : undefined, signal })).packages,
    get: async (id) => (await request(`/packages/${id}`)).package,
    create: async (body) => (await request('/packages', { method: 'POST', body })).package,
    update: async (id, body) => (await request(`/packages/${id}`, { method: 'PUT', body })).package,
    // Hapus permanen. Backend menolak kalau paket sudah dipakai riwayat membership (pakai update({ isActive: false }) untuk menonaktifkan).
    remove: (id) => request(`/packages/${id}`, { method: 'DELETE' }),
  },

  members: {
    list: async ({ search, active, signal } = {}) =>
      (await request('/members', { query: { search, active: active ? 'true' : undefined }, signal })).members,
    get: async (id) => (await request(`/members/${id}`)).member,
    create: async (body) => (await request('/members', { method: 'POST', body })).member,
    update: async (id, body) => (await request(`/members/${id}`, { method: 'PUT', body })).member,
    // Backend menonaktifkan member (tidak menghapus). Untuk mengaktifkan lagi pakai update({ ..., isActive: true }).
    deactivate: (id) => request(`/members/${id}`, { method: 'DELETE' }),
    memberships: async (id) => (await request(`/members/${id}/memberships`)).memberships,
    membershipStatus: (id) => request(`/members/${id}/membership-status`),
  },

  memberships: {
    activate: async (body) => (await request('/memberships', { method: 'POST', body })).membership,
  },

  checkins: {
    lookup: (body) => request('/checkins/lookup', { method: 'POST', body }),
    create: async (body) => (await request('/checkins', { method: 'POST', body })).checkin,
    // Tanpa date, backend memakai hari ini (WITA).
    listByDate: async (date) => (await request('/checkins', { query: { date } })).checkins,
    remove: (id) => request(`/checkins/${id}`, { method: 'DELETE' }),
  },

  products: {
    list: async ({ activeOnly = false, signal } = {}) =>
      (await request('/products', { query: activeOnly ? { active: 'true' } : undefined, signal })).products,
    create: async (body) => (await request('/products', { method: 'POST', body })).product,
    update: async (id, body) => (await request(`/products/${id}`, { method: 'PUT', body })).product,
    // Backend cuma nonaktifin, biar riwayat penjualan tetap nyambung ke produknya
    deactivate: (id) => request(`/products/${id}`, { method: 'DELETE' }),
  },

  sales: {
    // Harga sama totalnya dihitung server dari tabel produk
    create: async (body) => (await request('/sales', { method: 'POST', body })).sale,
  },

  transactions: {
    listByDate: async (date, { signal } = {}) =>
      (await request('/transactions', { query: { date }, signal })).transactions,
  },

  analytics: {
    // Payload dari tim DS, { payload, updatedAt }
    dashboard: ({ signal } = {}) => request('/analytics/dashboard', { signal }),
    bi: () => request('/analytics/bi'),
  },
};
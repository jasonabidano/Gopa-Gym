// Penyimpanan data lokal (localStorage) + data awal (seed).
// Semua akses data dari store.jsx lewat file ini. Saat backend siap, cukup ganti
// isi file ini (atau pakai src/lib/api.js) tanpa mengubah halaman.
import { addDays, today } from './utils';
import { demoAccounts } from './config';

export const DATA_KEY = 'gopa-gym-frontend:data-v3';
export const SESSION_KEY = 'gopa-gym-frontend:session-v2';

export const PAGE_KEYS = [
  'dashboard',
  'members',
  'packages',
  'memberships',
  'checkin',
  'attendance',
  'transactions',
  'analytics',
];
export const ADMIN_DEFAULT = ['dashboard', 'members', 'packages', 'memberships', 'checkin', 'attendance', 'transactions'];

export const newQrToken = () =>
  Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

export function seed() {
  const t = today();
  const packages = [
    { id: 1, name: 'Harian', price: 10000, durationDays: 1, isActive: true },
    { id: 2, name: 'Bulanan', price: 100000, durationDays: 30, isActive: true },
  ];
  const rows = [
    ['GPA-0001', 'Arif Rahman', '0812-1000-0001', 'Karangasem', -10, 2],
    ['GPA-0002', 'Sinta Dewi', '0812-1000-0002', 'Amlapura', -30, 2],
    ['GPA-0003', 'Bagas Wirawan', '0812-1000-0003', 'Culik', -100, 2],
    ['GPA-0004', 'Citra Dewi', '0812-1000-0004', 'Karangasem', -45, 2],
    ['GPA-0005', 'Dimas Saputra', '0812-1000-0005', 'Abang', -5, 1],
  ];
  const members = rows.map(([memberCode, fullName, phone, address, offset], i) => ({
    id: i + 1,
    memberCode,
    fullName,
    phone,
    address,
    email: '',
    photoUrl: null,
    joinedAt: addDays(t, offset),
    qrToken: newQrToken(),
  }));
  const memberships = rows.map(([, , , , offset, pkgId], i) => {
    const pkg = packages.find((p) => p.id === pkgId);
    const startDate = addDays(t, offset);
    return {
      id: i + 1,
      memberId: i + 1,
      packageId: pkgId,
      type: 'activation',
      startDate,
      endDate: addDays(startDate, pkg.durationDays),
      createdAt: startDate,
    };
  });
  const transactions = rows.map(([, , , , offset, pkgId], i) => {
    const pkg = packages.find((p) => p.id === pkgId);
    return {
      id: i + 1,
      memberId: i + 1,
      amount: pkg.price,
      method: 'cash',
      paidAt: addDays(t, offset),
      note: `Aktivasi ${pkg.name}`,
    };
  });
  const attendance = [
    { id: 1, memberId: 1, date: addDays(t, -1), time: '08:12:00' },
    { id: 2, memberId: 2, date: addDays(t, -1), time: '07:50:00' },
    { id: 3, memberId: 5, date: addDays(t, -2), time: '18:03:00' },
  ];
  const users = demoAccounts.map(({ email, password, role, name, memberId }) => ({
    email,
    password,
    role,
    name,
    memberId,
  }));
  return {
    packages,
    members,
    memberships,
    transactions,
    attendance,
    users,
  };
}

function read(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}


// Pastikan akun demo (Admin, Owner, Member) selalu ada, termasuk di data lama.
function withDemoUsers(users = []) {
  const have = new Set(users.map((u) => u.email.toLowerCase()));
  const missing = demoAccounts
    .filter((a) => !have.has(a.email.toLowerCase()))
    .map(({ email, password, role, name, memberId }) => ({ email, password, role, name, memberId }));
  return [...users, ...missing];
}

export function loadData() {
  const d = read(DATA_KEY) || seed();
  return {
    ...d,
    users: withDemoUsers(d.users.filter((u) => u.role !== 'owner')),
    packages: d.packages.map((p) => (p.isActive === undefined ? { ...p, isActive: true } : p)),
    members: d.members.map((m) => (m.qrToken ? m : { ...m, qrToken: newQrToken() })),
  };
}

export function saveData(data) {
  localStorage.setItem(DATA_KEY, JSON.stringify(data));
}

// Sesi hanya di sessionStorage: hilang saat tab ditutup. Sesi lama di localStorage dibersihkan.
export function loadSession() {
  localStorage.removeItem(SESSION_KEY);
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else sessionStorage.removeItem(SESSION_KEY);
}
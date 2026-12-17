export const toISODate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const today = () => toISODate();

export const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return toISODate(d);
};

export const daysBetween = (from, to) =>
  Math.round((new Date(`${to}T00:00:00`) - new Date(`${from}T00:00:00`)) / 86400000);

export const fmtDate = (iso) =>
  iso
    ? new Date(`${iso}T00:00:00`).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
    : '-';

export const fmtRp = (n) => `Rp ${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;

// Input nominal: simpan angka saja, tampilkan dengan titik ribuan (10.000)
export const digitsOnly = (v) => String(v ?? '').replace(/\D/g, '');
export const withThousands = (v) => digitsOnly(v).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export const nowTime = () => new Date().toTimeString().slice(0, 8);

export const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

export const nextId = (list) => Math.max(0, ...list.map((x) => x.id)) + 1;

export const nextCode = (members) => {
  const max = members.reduce((m, x) => Math.max(m, parseInt(x.memberCode.replace(/\D/g, ''), 10) || 0), 0);
  return `GPA-${String(max + 1).padStart(4, '0')}`;
};

export const MEMBERSHIP_TYPE_LABEL = { activation: 'Aktivasi', renewal: 'Perpanjangan' };

// Debit belum ada di kontrak API (keputusan #5 belum diambil), jadi belum ditampilkan.
export const PAYMENT_METHODS = [
  { value: 'cash', label: 'Tunai' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'qris', label: 'QRIS' },
];
export const PAYMENT_METHOD_LABEL = Object.fromEntries(PAYMENT_METHODS.map((m) => [m.value, m.label]));

export function currentMembership(memberships, memberId) {
  return (
    memberships
      .filter((m) => m.memberId === memberId)
      .sort((a, b) => b.endDate.localeCompare(a.endDate))[0] || null
  );
}

export function statusOf(memberships, memberId) {
  const cur = currentMembership(memberships, memberId);
  if (!cur) return 'none';
  return cur.endDate >= today() ? 'active' : 'expired';
}

const csvCell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const toCsv = (rows) => `\uFEFF${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;

export function downloadCsv(filename, rows) {
  const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

// Anggota nonaktif (soft delete) tetap ada di riwayat, tapi tidak tampil di daftar kerja.
export const isMemberActive = (m) => !m?.deletedAt;

// Paket nonaktif tidak bisa dipilih untuk aktivasi baru, tapi tetap tampil di riwayat.
export const isPackageActive = (p) => p?.isActive !== false;

// Anggota yang punya riwayat membership, transaksi, atau kehadiran tidak boleh dihapus permanen.
export const memberHasHistory = (d, id) =>
  d.memberships.some((x) => x.memberId === id) ||
  d.transactions.some((x) => x.memberId === id) ||
  d.attendance.some((x) => x.memberId === id);
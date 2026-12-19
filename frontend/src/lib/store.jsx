import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  addDays,
  currentMembership,
  isMemberActive,
  isPackageActive,
  memberHasHistory,
  MEMBERSHIP_TYPE_LABEL,
  nextCode,
  nextId,
  nowTime,
  statusOf,
  today,
} from './utils';
import { PAGE_KEYS, loadData, loadSession, newQrToken, saveData, saveSession } from './localData';
import { api as backend, isApiConfigured, tokenStore } from './api';

export { PAGE_KEYS, newQrToken };

export const homeFor = (role) => (role === 'member' ? '/member' : '/admin');

export const qrValueOf = (m) => (m?.qrToken ? `${m.memberCode}|${m.qrToken}` : m?.memberCode ?? '');

// Mengubah bentuk data backend ke bentuk yang dipakai halaman (sama dengan data lokal).
const WITA = 'Asia/Makassar';
const timeOf = (iso) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: WITA });
const dateOf = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: WITA });

const fromApiMember = (m) => ({
  id: m.id,
  memberCode: m.memberCode,
  qrToken: m.qrToken,
  fullName: m.fullName,
  phone: m.phone,
  address: m.address || '',
  photoUrl: m.photoUrl,
  joinedAt: m.joinedAt,
  deletedAt: m.isActive ? null : today(),
});

const fromApiMembership = (m, memberId) => ({
  id: m.id,
  memberId,
  packageId: m.package?.id ?? m.packageId,
  type: m.type,
  startDate: m.startDate,
  endDate: m.endDate,
  createdAt: m.createdAt,
});

const fromApiCheckin = (c) => ({ id: c.id, memberId: c.member.id, date: c.checkinDate, time: timeOf(c.checkedInAt) });

// Membaca hasil scan "KODE" atau "KODE|TOKEN" lalu menilai apakah check-in boleh dilakukan.
function evaluateScan(d, raw) {
  const text = (raw || '').trim();
  if (!text) return { ok: false, msg: 'Masukkan kode QR/barcode anggota.' };
  const [code, token] = text.toUpperCase().split('|');
  const member = d.members.find((x) => x.memberCode === code);
  if (!member) return { ok: false, msg: `QR Code "${code}" tidak dikenal.` };
  if (!isMemberActive(member)) return { ok: false, msg: `${member.fullName} sudah dinonaktifkan. Check-in ditolak.` };
  if (token !== undefined && token !== member.qrToken) {
    return { ok: false, msg: `QR ${member.fullName} sudah tidak berlaku. Minta anggota menampilkan QR terbaru.` };
  }
  const status = statusOf(d.memberships, member.id);
  const membership = currentMembership(d.memberships, member.id);
  const pkg = membership ? d.packages.find((p) => p.id === membership.packageId) : null;
  const alreadyToday = d.attendance.some((a) => a.memberId === member.id && a.date === today());
  const lastCheckin =
    d.attendance
      .filter((a) => a.memberId === member.id)
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))[0] || null;

  let blocked = null;
  if (status !== 'active') {
    blocked = `${member.fullName}: membership ${status === 'none' ? 'belum tersedia' : 'sudah kedaluwarsa'}. Check-in ditolak.`;
  } else if (alreadyToday) {
    blocked = `${member.fullName} sudah check-in hari ini.`;
  }
  return { ok: true, raw: text, member, status, membership, pkg, lastCheckin, blocked };
}

const StoreCtx = createContext(null);

export function StoreProvider({ children }) {
  const [data, setData] = useState(loadData);
  const [session, setSession] = useState(loadSession);

  useEffect(() => {
    saveData(data);
  }, [data]);

  useEffect(() => {
    saveSession(session);
  }, [session]);

  // Kalau VITE_API_URL diisi, paket, anggota, membership, dan check-in hari ini diambil dari backend.
  // Transaksi dan kehadiran lama masih lokal sampai backend punya endpoint-nya.
  const refreshPackages = () =>
    backend.packages.list().then((packages) => setData((d) => ({ ...d, packages })));

  const refreshAll = () =>
    Promise.all([backend.packages.list(), backend.members.list(), backend.checkins.listByDate()]).then(
      async ([packages, members, checkins]) => {
        const memberships = await Promise.all(
          members.map((m) => backend.members.memberships(m.id).then((list) => list.map((x) => fromApiMembership(x, m.id)))),
        );
        setData((d) => ({
          ...d,
          packages,
          members: members.map(fromApiMember),
          memberships: memberships.flat(),
          attendance: checkins.map(fromApiCheckin),
        }));
      },
    );

  // Akun member ditolak di endpoint admin, jadi datanya diambil dari GET /me
  const refreshMe = async () => {
    const packages = await backend.packages.list();
    const me = await backend.me.get();
    const memberId = me.member.id;
    const attendance = [];
    if (me.lastCheckin) {
      const time = timeOf(me.lastCheckin.checkedInAt);
      attendance.push({ id: 'terakhir', memberId, date: me.lastCheckin.checkinDate, time });
    }
    setData((d) => ({
      ...d,
      packages,
      members: [fromApiMember(me.member)],
      memberships: me.memberships.map((x) => fromApiMembership(x, memberId)),
      attendance,
    }));
  };

  useEffect(() => {
    if (!isApiConfigured()) return;
    if (session && session.role === 'member') {
      refreshMe().catch((err) => console.error(err.message));
      return;
    }
    // Sebelum login cuma daftar paket yang boleh diambil, buat landing page
    if (session) {
      refreshAll().catch((err) => console.error(err.message));
    } else {
      refreshPackages().catch((err) => console.error(err.message));
    }
  }, [session]);

  const api = useMemo(() => {
    const patch = (key, fn) => setData((d) => ({ ...d, [key]: fn(d[key]) }));
    const apiCall = (req) =>
      req.then(refreshAll).then(() => ({ ok: true }), (err) => ({ ok: false, msg: err.message }));

    return {
      data,
      session,

      login(email, password) {
        if (isApiConfigured()) {
          return backend.auth
            .login({ email, password })
            .then(({ accessToken, user }) => {
              tokenStore.set(accessToken);
              setSession({ email, role: user.role, name: user.name, memberId: user.memberId });
              return { ok: true };
            })
            .catch((err) => ({ ok: false, msg: err.message }));
        }
        const u = data.users.find(
          (x) => x.email.toLowerCase() === email.toLowerCase() && x.password === password,
        );
        if (!u) return { ok: false, msg: 'Email atau password salah.' };
        const owner = u.memberId ? data.members.find((m) => m.id === u.memberId) : null;
        if (owner && !isMemberActive(owner)) {
          return { ok: false, msg: 'Akun anggota ini sudah dinonaktifkan. Hubungi admin Gopa Gym.' };
        }
        setSession({ email: u.email, role: u.role, name: u.name, memberId: u.memberId ?? null });
        return { ok: true };
      },

      logout() {
        tokenStore.clear();
        setSession(null);
      },

      // Ganti password member, lewat PUT /me/password kalau backend dipakai.
      changePassword(currentPassword, newPassword) {
        if (isApiConfigured()) {
          return backend.me
            .changePass({ currentPassword, newPassword })
            .then(() => ({ ok: true }), (err) => ({ ok: false, msg: err.message }));
        }
        const email = (session?.email || '').toLowerCase();
        const user = data.users.find((u) => u.email.toLowerCase() === email);
        if (!user) return { ok: false, msg: 'Akun tidak ditemukan.' };
        if (user.password !== currentPassword) return { ok: false, msg: 'Password saat ini salah.' };
        setData((d) => ({
          ...d,
          users: d.users.map((u) =>
            u.email.toLowerCase() === email ? { ...u, ['password']: newPassword } : u,
          ),
        }));
        return { ok: true };
      },

      can(page) {
  return session?.role === 'admin';
      },

      saveMember(form) {
        if (isApiConfigured()) {
          if (form.photoUrl) {
            return Promise.resolve({ ok: false, msg: 'Foto belum bisa disimpan ke server. Kosongkan foto dulu.' });
          }
          const body = { fullName: form.fullName, phone: form.phone, address: form.address };
          const req = form.id ? backend.members.update(form.id, body) : backend.members.create(body);
          return req.then(
            (m) => refreshAll().then(() => ({ ok: true, id: m?.id ?? form.id })),
            (err) => ({ ok: false, msg: err.message }),
          );
        }
        const { password, ...member } = form;
        const email = (member.email || '').trim().toLowerCase();
        const takenBy = data.users.find((u) => u.email.toLowerCase() === email && u.memberId !== member.id);
        if (email && takenBy) return { ok: false, msg: 'Email ini sudah dipakai akun lain.' };
        if (!member.id && !password) return { ok: false, msg: 'Password akun member wajib diisi.' };

        const existingUser = member.id ? data.users.find((u) => u.memberId === member.id) : null;
        const id = member.id || nextId(data.members);

        setData((d) => {
          const members = member.id
            ? d.members.map((m) => (m.id === member.id ? { ...m, ...member } : m))
            : [
                ...d.members,
                {
                  ...member,
                  id,
                  memberCode: nextCode(d.members),
                  joinedAt: today(),
                  qrToken: newQrToken(),
                },
              ];

          let users = d.users;
          if (existingUser) {
            users = users.map((u) =>
              u.memberId === id
                ? {
                    ...u,
                    email: email || u.email,
                    name: member.fullName,
                    ...(password ? { password } : {}),
                  }
                : u,
            );
          } else if (email && password) {
            users = [...users, { email, password, role: 'member', name: member.fullName, memberId: id }];
          }
          return { ...d, members, users };
        });
        return { ok: true, id };
      },

      // Hapus permanen hanya untuk anggota tanpa riwayat (mis. salah input).
      deleteMember(id) {
        // Backend tidak menghapus member, jadi di mode API hanya dinonaktifkan.
        if (isApiConfigured()) return apiCall(backend.members.deactivate(id));
        if (memberHasHistory(data, id)) {
          return { ok: false, msg: 'Anggota punya riwayat membership, transaksi, atau kehadiran. Nonaktifkan saja.' };
        }
        setData((d) => ({
          ...d,
          members: d.members.filter((m) => m.id !== id),
          users: d.users.filter((u) => u.memberId !== id),
        }));
        return { ok: true };
      },

      // Soft delete: data dan riwayat tetap ada, anggota tidak bisa login atau check-in.
      deactivateMember(id) {
        if (isApiConfigured()) return apiCall(backend.members.deactivate(id));
        patch('members', (list) => list.map((m) => (m.id === id ? { ...m, deletedAt: today() } : m)));
      },

      reactivateMember(id) {
        if (isApiConfigured()) {
          const m = data.members.find((x) => x.id === id);
          if (!m) return Promise.resolve({ ok: false, msg: 'Anggota tidak ditemukan.' });
          return apiCall(
            backend.members.update(id, { fullName: m.fullName, phone: m.phone, address: m.address, isActive: true }),
          );
        }
        patch('members', (list) => list.map((m) => (m.id === id ? { ...m, deletedAt: null } : m)));
      },

      savePackage(form) {
        if (isApiConfigured()) {
          const body = { name: form.name, price: form.price, durationDays: form.durationDays };
          const req = form.id ? backend.packages.update(form.id, body) : backend.packages.create(body);
          req.then(refreshPackages).catch((err) => window.alert(err.message));
          return form.id ?? null;
        }
        if (form.id) {
          patch('packages', (list) => list.map((p) => (p.id === form.id ? { ...p, ...form } : p)));
          return form.id;
        }
        const id = nextId(data.packages);
        patch('packages', (list) => [...list, { ...form, id: nextId(list), isActive: true }]);
        return id;
      },

      // Paket tidak dihapus karena masih dipakai riwayat membership.
      setPackageActive(id, isActive) {
        if (isApiConfigured()) {
          const p = data.packages.find((x) => String(x.id) === String(id));
          if (!p) return;
          backend.packages
            .update(id, {
              name: p.name,
              price: p.price,
              durationDays: p.durationDays,
              ...(p.description ? { description: p.description } : {}),
              isActive,
            })
            .then(refreshPackages)
            .catch((err) => window.alert(err.message));
          return;
        }
        patch('packages', (list) => list.map((p) => (p.id === id ? { ...p, isActive } : p)));
      },

      deletePackage(id) {
        if (isApiConfigured()) {
          return backend.packages
            .remove(id)
            .then(refreshPackages)
            .then(() => ({ ok: true }), (err) => ({ ok: false, msg: err.message }));
        }
        if (data.memberships.some((m) => String(m.packageId) === String(id))) {
          return { ok: false, msg: 'Paket sudah dipakai di riwayat membership. Nonaktifkan saja.' };
        }
        patch('packages', (list) => list.filter((p) => String(p.id) !== String(id)));
        return { ok: true };
      },

      activateMembership({ memberId, packageId, start, payment }) {
        if (isApiConfigured()) {
          if (!payment) return Promise.resolve({ ok: false, msg: 'Pembayaran wajib dicatat. Centang "Catat pembayaran sekaligus".' });
          return backend.memberships
            .activate({
              memberId,
              packageId,
              startDate: start,
              payment: { method: payment.method, amount: payment.amount },
            })
            .then((m) => refreshAll().then(() => ({ ok: true, id: m.id, type: MEMBERSHIP_TYPE_LABEL[m.type] })))
            .catch((err) => ({ ok: false, msg: err.message }));
        }
        const pkg = data.packages.find((p) => String(p.id) === String(packageId));
        if (!pkg) return { ok: false, msg: 'Paket tidak ditemukan.' };
        if (!isPackageActive(pkg)) return { ok: false, msg: `Paket ${pkg.name} sudah nonaktif. Pilih paket lain.` };
        const member = data.members.find((m) => m.id === memberId);
        if (!member || !isMemberActive(member)) return { ok: false, msg: 'Anggota tidak aktif.' };
        const cur = currentMembership(data.memberships, memberId);
        const isRenewal = !!cur && cur.endDate > start;
        const from = isRenewal ? cur.endDate : start;
        const type = isRenewal ? 'renewal' : 'activation';
        const id = nextId(data.memberships);
        setData((d) => ({
          ...d,
          memberships: [
            ...d.memberships,
            {
              id,
              memberId,
              packageId: pkg.id,
              type,
              startDate: from,
              endDate: addDays(from, pkg.durationDays),
              createdAt: today(),
            },
          ],
          transactions:
            payment && payment.amount > 0
              ? [
                  ...d.transactions,
                  {
                    id: nextId(d.transactions),
                    memberId,
                    amount: payment.amount,
                    method: payment.method,
                    paidAt: start,
                    note: `${MEMBERSHIP_TYPE_LABEL[type]} ${pkg.name}`,
                  },
                ]
              : d.transactions,
        }));
        return { ok: true, id, type: MEMBERSHIP_TYPE_LABEL[type] };
      },

      deleteAttendance(id) {
        if (isApiConfigured()) return apiCall(backend.checkins.remove(id));
        patch('attendance', (list) => list.filter((a) => a.id !== id));
      },

      // Langkah 1 check-in: cek QR dan nilai kelayakannya. Belum menyimpan apa pun.
      // Petugas mencocokkan wajah dengan foto, lalu memanggil checkIn() untuk konfirmasi.
      lookupMember(raw, memberId) {
        if (isApiConfigured()) {
          const text = (raw || '').trim();
          if (!text) return Promise.resolve({ ok: false, msg: 'Masukkan kode QR/barcode anggota.' });
          // Cari manual kirim id member, soalnya server nolak kode anggota tanpa token QR
          const body = memberId ? { memberId } : { qrValue: text };
          return backend.checkins
            .lookup(body)
            .then((res) => {
              const local = data.members.find((m) => m.id === res.member.id);
              return {
                ok: true,
                raw: text,
                memberId,
                member: { ...res.member, phone: local?.phone ?? '' },
                status: res.status,
                membership: res.membership,
                pkg: res.membership ? { name: res.membership.package.name } : null,
                lastCheckin: res.lastCheckinAt ? { date: dateOf(res.lastCheckinAt), time: timeOf(res.lastCheckinAt) } : null,
                blocked: res.blocked,
              };
            })
            .catch((err) => ({ ok: false, msg: err.message }));
        }
        return evaluateScan(data, raw);
      },

      // Langkah 2 check-in: simpan kehadiran setelah petugas menyatakan wajah cocok.
      checkIn(raw, memberId) {
        if (isApiConfigured()) {
          const body = memberId ? { memberId } : { qrValue: (raw || '').trim() };
          return backend.checkins
            .create(body)
            .then((c) => refreshAll().then(() => ({ ok: true, msg: `Check-in ${c.member.fullName} berhasil.` })))
            .catch((err) => ({ ok: false, msg: err.message }));
        }
        const res = evaluateScan(data, raw);
        if (!res.ok) return res;
        if (res.blocked) return { ok: false, msg: res.blocked };
        const m = res.member;
        setData((d) => ({
          ...d,
          attendance: [
            ...d.attendance,
            { id: nextId(d.attendance), memberId: m.id, date: today(), time: nowTime() },
          ],
          members: d.members.map((x) => (x.id === m.id ? { ...x, qrToken: newQrToken() } : x)),
        }));
        return { ok: true, msg: `Check-in ${m.fullName} berhasil. QR anggota sudah diganti.` };
      },
    };
  }, [data, session]);

  return <StoreCtx.Provider value={api}>{children}</StoreCtx.Provider>;
}

export const useStore = () => useContext(StoreCtx);
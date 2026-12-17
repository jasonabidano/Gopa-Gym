import { useState } from 'react';
import { qrValueOf, useStore } from '../../lib/store';
import { config } from '../../lib/config';
import { isApiConfigured } from '../../lib/api';
import {
  currentMembership,
  downloadCsv,
  fmtDate,
  isMemberActive,
  MEMBERSHIP_TYPE_LABEL,
  memberHasHistory,
  PAYMENT_METHODS,
  statusOf,
  today,
} from '../../lib/utils';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Field,
  Modal,
  Notice,
  SaveButton,
  Select,
  TD,
  TH,
  inputCls,
  useSaveState,
} from '../../components/ui';
import { IconBan, IconCheck, IconEdit, IconHistory, IconQr, IconRenew, IconTrash } from '../../components/icons';

const ActionIcon = ({ label, danger = false, onClick, children }) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    onClick={onClick}
    className={`flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted transition ${
      danger ? 'hover:text-danger' : 'hover:text-lime'
    }`}
  >
    {children}
  </button>
);
import Barcode from '../../components/Barcode';

const EMPTY = { fullName: '', phone: '', email: '', address: '', password: '', photoUrl: null };
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_PHOTO_BYTES = config.maxPhotoKb * 1024;
const STATUS_LABEL = { active: 'Aktif', expired: 'Kedaluwarsa', none: 'Belum ada membership' };
const EMPTY_ACTIVATION = { on: false, packageId: '', start: '', pay: true, amount: '', method: 'cash' };

function validateActivation(a) {
  const e = {};
  if (!a.packageId) e.packageId = 'Pilih paket.';
  if (!a.start) e.start = 'Tanggal mulai wajib diisi.';
  if (a.pay && (a.amount === '' || Number(a.amount) <= 0)) e.amount = 'Nominal pembayaran harus lebih dari 0.';
  return e;
}

function ActivationFields({ packages, value, onChange, errors }) {
  const onPackage = (id) => {
    const pkg = packages.find((p) => String(p.id) === String(id));
    onChange({ ...value, packageId: id, amount: pkg ? String(pkg.price) : '' });
  };
  return (
    <>
      <Field label="Paket" error={errors.packageId}>
        <Select
          value={value.packageId}
          onChange={(v) => onPackage(v)}
          options={[
            { value: '', label: 'Pilih paket' },
            ...packages.map((p) => ({ value: String(p.id), label: `${p.name} · ${p.durationDays} hari` })),
          ]}
        />
      </Field>
      <Field label="Tanggal mulai" error={errors.start}>
        <input
          type="date"
          className={inputCls}
          value={value.start}
          onChange={(e) => onChange({ ...value, start: e.target.value })}
        />
      </Field>
      <label className="flex items-center gap-2 text-sm text-text">
        <input
          type="checkbox"
          checked={value.pay}
          onChange={(e) => onChange({ ...value, pay: e.target.checked })}
          className="accent-lime"
        />
        Catat pembayaran sekaligus
      </label>
      {value.pay && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nominal (Rp)" error={errors.amount}>
            <input
              type="number"
              min="0"
              className={inputCls}
              value={value.amount}
              onChange={(e) => onChange({ ...value, amount: e.target.value })}
            />
          </Field>
          <Field label="Metode">
            <Select
              value={value.method}
              onChange={(v) => onChange({ ...value, method: v })}
              options={PAYMENT_METHODS}
            />
          </Field>
        </div>
      )}
    </>
  );
}

export default function Members() {
  const { data, saveMember, activateMembership, deleteMember, deactivateMember, reactivateMember } = useStore();
  const saveForm = useSaveState();
  const saveRenew = useSaveState();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [form, setForm] = useState(EMPTY);
  const [activation, setActivation] = useState(EMPTY_ACTIVATION);
  const [errors, setErrors] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [modal, setModal] = useState(null);
  const [barcodeMember, setBarcodeMember] = useState(null);
  const [target, setTarget] = useState(null);

  const rows = data.members
    .map((m) => {
      const cur = currentMembership(data.memberships, m.id);
      return {
        m,
        cur,
        status: statusOf(data.memberships, m.id),
        pkg: cur && data.packages.find((p) => p.id === cur.packageId),
      };
    })
    .filter(({ m, status }) => {
      const term = q.trim().toLowerCase();
      const matchText = !term || [m.fullName, m.memberCode, m.phone].some((v) => v.toLowerCase().includes(term));
      if (!matchText) return false;
      // Anggota nonaktif hanya muncul di filter "Nonaktif".
      if (filter === 'inactive') return !isMemberActive(m);
      if (!isMemberActive(m)) return false;
      return filter === 'all' || status === filter;
    });

  const exportMembers = () => {
    const header = ['Anggota', 'ID', 'Telepon', 'Paket', 'Status', 'Berakhir'];
    const body = rows.map(({ m, cur, status, pkg }) => [
      m.fullName,
      m.memberCode,
      m.phone,
      pkg?.name ?? '-',
      isMemberActive(m) ? STATUS_LABEL[status] : 'Nonaktif',
      cur ? cur.endDate : '',
    ]);
    downloadCsv(`anggota-${today()}.csv`, [header, ...body]);
  };

  const openNew = () => {
    setEditingId(null);
    setForm(EMPTY);
    setActivation({ ...EMPTY_ACTIVATION, start: today() });
    setErrors({});
    setModal('form');
  };

  const openRenew = (m) => {
    setTarget(m);
    setActivation({ ...EMPTY_ACTIVATION, start: today() });
    setErrors({});
    setModal('renew');
  };

  const openHistory = (m) => {
    setTarget(m);
    setModal('history');
  };

  const openEdit = (m) => {
    setEditingId(m.id);
    const acc = data.users.find((u) => u.memberId === m.id);
    setForm({
      fullName: m.fullName,
      phone: m.phone,
      email: acc?.email || m.email || '',
      address: m.address || '',
      password: '',
      photoUrl: m.photoUrl || null,
    });
    setErrors({});
    setModal('form');
  };

  const validate = () => {
    const e = {};
    if (!form.fullName.trim()) e.fullName = 'Nama wajib diisi.';
    if (!form.phone.trim()) e.phone = 'Nomor telepon wajib diisi.';
    else if (!/^[0-9+\-\s]{8,20}$/.test(form.phone.trim())) e.phone = 'Nomor telepon tidak valid.';
    if (!form.address.trim()) e.address = 'Alamat wajib diisi.';
    // Akun login member belum ada di backend, jadi email dan password tidak diperiksa di mode API.
    if (!isApiConfigured()) {
      if (!form.email.trim()) e.email = 'Email wajib diisi (dipakai untuk login member).';
      else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'Format email tidak valid.';
      if (!editingId && !form.password) e.password = 'Password wajib diisi untuk akun member.';
      else if (form.password && form.password.length < 6) e.password = 'Password minimal 6 karakter.';
    }
    if (!editingId && activation.on) Object.assign(e, validateActivation(activation));
    return e;
  };

  const submitRenew = async (ev) => {
    ev.preventDefault();
    const e = validateActivation(activation);
    setErrors(e);
    if (Object.keys(e).length) return;
    saveRenew.begin();
    const res = await activateMembership({
      memberId: target.id,
      packageId: activation.packageId,
      start: activation.start,
      payment: activation.pay ? { amount: Number(activation.amount), method: activation.method } : null,
    });
    if (!res.ok) {
      saveRenew.abort();
      setErrors({ form: res.msg });
      return;
    }
    saveRenew.succeed(() => setModal(null));
  };

  const submit = async (ev) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    saveForm.begin();
    const res = await saveMember({
      ...(editingId ? { id: editingId } : {}),
      fullName: form.fullName.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      password: form.password,
      photoUrl: form.photoUrl,
    });
    if (!res.ok) {
      saveForm.abort();
      setErrors({ form: res.msg });
      return;
    }
    if (!editingId && activation.on) {
      const ma = await activateMembership({
        memberId: res.id,
        packageId: activation.packageId,
        start: activation.start,
        payment: activation.pay ? { amount: Number(activation.amount), method: activation.method } : null,
      });
      if (!ma.ok) {
        saveForm.abort();
        setEditingId(res.id);
        setActivation((a) => ({ ...a, on: false }));
        setErrors({ form: `Anggota sudah disimpan, tetapi membership belum aktif: ${ma.msg}` });
        return;
      }
    }
    saveForm.succeed(() => setModal(null));
  };

  const onPhoto = (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) {
      setErrors((x) => ({ ...x, photo: 'Format harus JPG, PNG, atau WEBP.' }));
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setErrors((x) => ({ ...x, photo: `Ukuran foto maksimal ${config.maxPhotoKb} KB.` }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((f) => ({ ...f, photoUrl: reader.result }));
      setErrors((x) => ({ ...x, photo: undefined }));
    };
    reader.readAsDataURL(file);
  };

  // Anggota dengan riwayat hanya dinonaktifkan supaya pendapatan dan kehadiran lama tidak berubah.
  const remove = (m) => {
    if (memberHasHistory(data, m.id)) {
      const ok = window.confirm(
        `Nonaktifkan anggota ${m.fullName}? Riwayat membership, transaksi, dan check-in tetap tersimpan. Anggota tidak bisa login atau check-in sampai diaktifkan lagi.`,
      );
      if (ok) deactivateMember(m.id);
    } else if (window.confirm(`Hapus anggota ${m.fullName}? Belum ada riwayat, data akan dihapus permanen.`)) {
      deleteMember(m.id);
    }
  };

  const renderActions = (m) => (
    <div className="flex flex-wrap items-center gap-2">
      {isMemberActive(m) && (
        <>
          <ActionIcon label="Perpanjang" onClick={() => openRenew(m)}>
            <IconRenew />
          </ActionIcon>
          <ActionIcon label="Riwayat" onClick={() => openHistory(m)}>
            <IconHistory />
          </ActionIcon>
          <ActionIcon
            label="Barcode"
            onClick={() => {
              setBarcodeMember(m);
              setModal('barcode');
            }}
          >
            <IconQr size={14} />
          </ActionIcon>
        </>
      )}
      <ActionIcon label="Edit" onClick={() => openEdit(m)}>
        <IconEdit />
      </ActionIcon>
      {isMemberActive(m) ? (
        <ActionIcon
          label={memberHasHistory(data, m.id) ? 'Nonaktifkan' : 'Hapus'}
          danger
          onClick={() => remove(m)}
        >
          {memberHasHistory(data, m.id) ? <IconBan /> : <IconTrash />}
        </ActionIcon>
      ) : (
        <ActionIcon label="Aktifkan" onClick={() => reactivateMember(m.id)}>
          <IconCheck />
        </ActionIcon>
      )}
    </div>
  );

  return (
    <>
      <div className="mb-4 flex gap-3 sm:justify-end">
        <Button variant="secondary" size="sm" onClick={exportMembers} className="flex-1 sm:flex-none">
          Ekspor CSV
        </Button>
        <Button size="sm" onClick={openNew} className="flex-1 sm:flex-none">
          + Tambah anggota
        </Button>
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <input
          className={`${inputCls} sm:max-w-sm`}
          placeholder="Cari nama, ID, atau nomor telepon..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Select
          className="w-full sm:w-auto"
          value={filter}
          onChange={(v) => setFilter(v)}
          options={[
            { value: 'all', label: 'Semua status' },
            { value: 'active', label: 'Aktif' },
            { value: 'expired', label: 'Kedaluwarsa' },
            { value: 'none', label: 'Belum ada membership' },
            { value: 'inactive', label: 'Nonaktif' },
          ]}
        />
      </div>

      <div className="space-y-3 md:hidden">
        {rows.length === 0 && (
          <Card>
            <p className="text-sm text-muted">Tidak ada anggota yang cocok.</p>
          </Card>
        )}
        {rows.map(({ m, cur, status, pkg }) => (
          <Card key={m.id} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={m.fullName} photo={m.photoUrl} />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-text">{m.fullName}</p>
                  <p className="text-xs text-muted">{m.memberCode}</p>
                </div>
              </div>
              <Badge status={isMemberActive(m) ? status : 'inactive'} />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 border-t border-border pt-4">
              <div>
                <p className="micro">Telepon</p>
                <p className="mt-1 text-sm text-text">{m.phone}</p>
              </div>
              <div>
                <p className="micro">Paket</p>
                <p className="mt-1 text-sm text-text">{pkg?.name ?? '-'}</p>
              </div>
              <div>
                <p className="micro">Berakhir</p>
                <p className="mt-1 text-sm text-text">{cur ? fmtDate(cur.endDate) : '-'}</p>
              </div>
            </div>
            <div className="mt-4 border-t border-border pt-4">{renderActions(m)}</div>
          </Card>
        ))}
      </div>

      <Card className="hidden overflow-hidden p-0 md:block">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className={TH}>Anggota</th>
                <th className={TH}>ID</th>
                <th className={TH}>Telepon</th>
                <th className={TH}>Paket</th>
                <th className={TH}>Status</th>
                <th className={TH}>Berakhir</th>
                <th className={TH}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td className={`${TD} text-muted`} colSpan={7}>
                    Tidak ada anggota yang cocok.
                  </td>
                </tr>
              )}
              {rows.map(({ m, cur, status, pkg }) => (
                <tr key={m.id} className="border-t border-border">
                  <td className={TD}>
                    <div className="flex items-center gap-3">
                      <Avatar name={m.fullName} photo={m.photoUrl} />
                      <span>{m.fullName}</span>
                    </div>
                  </td>
                  <td className={`${TD} whitespace-nowrap text-muted`}>{m.memberCode}</td>
                  <td className={TD}>{m.phone}</td>
                  <td className={TD}>{pkg?.name ?? '-'}</td>
                  <td className={TD}>
                    <Badge status={isMemberActive(m) ? status : 'inactive'} />
                  </td>
                  <td className={`${TD} text-muted`}>{cur ? fmtDate(cur.endDate) : '-'}</td>
                  <td className={TD}>{renderActions(m)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modal === 'form'} title={editingId ? 'Edit anggota' : 'Anggota baru'} onClose={() => setModal(null)}>
        <form onSubmit={submit} className="space-y-3" noValidate>
          <div className="flex items-center gap-3">
            <Avatar name={form.fullName || '?'} photo={form.photoUrl} size="h-12 w-12" />
            <div className="min-w-0 flex-1">
              <Field label="Foto profil (JPG/PNG/WEBP, maks 500 KB)" error={errors.photo}>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={onPhoto}
                  className="block w-full min-w-0 max-w-full text-sm text-muted file:mr-3 file:rounded-full file:border-0 file:bg-lime file:px-4 file:py-2 file:font-semibold file:text-ink"
                />
              </Field>
            </div>
          </div>
          <Field label="Nama lengkap" error={errors.fullName}>
            <input className={inputCls} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </Field>
          <Field label="Nomor telepon" error={errors.phone}>
            <input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field label="Alamat" error={errors.address}>
            <input className={inputCls} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </Field>
          {isApiConfigured() ? (
            <Notice ok={false}>Akun login member belum tersedia di server, jadi email dan password tidak disimpan.</Notice>
          ) : (
            <>
              <Field label="Email (login member)" error={errors.email}>
                <input
                  type="email"
                  className={inputCls}
                  placeholder="nama@email.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </Field>
              <Field
                label={editingId ? 'Password baru (kosongkan jika tidak diubah)' : 'Password akun member'}
                error={errors.password}
              >
                <input
                  type="password"
                  className={inputCls}
                  placeholder="Minimal 6 karakter"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </Field>
            </>
          )}
          {!editingId && (
            <div className="space-y-3 rounded-xl border border-border p-3">
              <label className="flex items-center gap-2 text-sm text-text">
                <input
                  type="checkbox"
                  checked={activation.on}
                  onChange={(e) => setActivation({ ...activation, on: e.target.checked })}
                  className="accent-lime"
                />
                Aktifkan membership sekarang
              </label>
              {activation.on && (
                <ActivationFields packages={data.packages} value={activation} onChange={setActivation} errors={errors} />
              )}
            </div>
          )}
          {errors.form && <Notice ok={false}>{errors.form}</Notice>}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" type="button" onClick={() => setModal(null)}>
              Batal
            </Button>
            <SaveButton state={saveForm.state} />
          </div>
        </form>
      </Modal>

      <Modal open={modal === 'renew'} title="Perpanjang membership" onClose={() => setModal(null)}>
        {target && (
          <form onSubmit={submitRenew} className="space-y-4" noValidate>
            <p className="text-text">
              {target.fullName} <span className="text-muted">({target.memberCode})</span>
            </p>
            <p className="text-xs text-muted">
              Jika membership masih aktif, perpanjangan dihitung dari tanggal berakhir.
            </p>
            <ActivationFields packages={data.packages} value={activation} onChange={setActivation} errors={errors} />
            {errors.form && <Notice ok={false}>{errors.form}</Notice>}
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="secondary" type="button" onClick={() => setModal(null)}>
                Batal
              </Button>
              <SaveButton state={saveRenew.state} label="Simpan perpanjangan" />
            </div>
          </form>
        )}
      </Modal>

      <Modal open={modal === 'history'} title="Riwayat membership" onClose={() => setModal(null)}>
        {target && (() => {
          const list = data.memberships
            .filter((x) => x.memberId === target.id)
            .sort((a, b) => b.startDate.localeCompare(a.startDate));
          return (
            <div className="space-y-4">
              <p className="text-text">{target.fullName}</p>
              {list.length === 0 && <p className="text-sm text-muted">Belum ada riwayat.</p>}
              {list.map((h) => {
                const pkg = data.packages.find((p) => p.id === h.packageId);
                return (
                  <div key={h.id} className="flex items-center justify-between gap-3 border-t border-border pt-3">
                    <div>
                      <p className="text-sm text-text">{pkg?.name ?? '-'}</p>
                      <p className="text-xs text-muted">
                        {MEMBERSHIP_TYPE_LABEL[h.type]} · {fmtDate(h.startDate)} – {fmtDate(h.endDate)}
                      </p>
                    </div>
                    <Badge status={h.endDate >= today() ? 'active' : 'expired'} />
                  </div>
                );
              })}
            </div>
          );
        })()}
      </Modal>

      <Modal open={modal === 'barcode'} title="Barcode anggota" onClose={() => setModal(null)}>
        {barcodeMember && (() => {
          const fresh = data.members.find((x) => x.id === barcodeMember.id) ?? barcodeMember;
          return (
            <div className="space-y-4 text-center">
              <p className="text-text">{fresh.fullName}</p>
              <div className="rounded-xl bg-white p-4">
                <Barcode value={qrValueOf(fresh)} label={fresh.memberCode} />
              </div>
              <Notice ok>Kode unik: {fresh.memberCode}. QR akan berganti setelah check-in berikutnya.</Notice>
            </div>
          );
        })()}
      </Modal>
    </>
  );
}

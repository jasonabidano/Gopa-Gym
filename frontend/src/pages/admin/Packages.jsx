import { useState } from 'react';
import { useStore } from '../../lib/store';
import { fmtRp, isPackageActive } from '../../lib/utils';
import { Badge, Button, Card, Field, Modal, SaveButton, TD, TH, inputCls, useSaveState } from '../../components/ui';
import { IconTrash } from '../../components/icons';

const EMPTY = { name: '', price: '', durationDays: '' };

export default function Packages() {
  const { data, savePackage, setPackageActive, deletePackage } = useStore();
  const [modal, setModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const save = useSaveState();

  const openNew = () => {
    setEditingId(null);
    setForm(EMPTY);
    setErrors({});
    setModal(true);
  };

  const openEdit = (p) => {
    setEditingId(p.id);
    setForm({ name: p.name, price: String(p.price), durationDays: String(p.durationDays) });
    setErrors({});
    setModal(true);
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Nama paket wajib diisi.';
    if (form.price === '') e.price = 'Harga wajib diisi.';
    else if (!Number.isFinite(Number(form.price)) || Number(form.price) < 0) e.price = 'Harga tidak boleh negatif.';
    if (form.durationDays === '') e.durationDays = 'Durasi wajib diisi.';
    else if (!Number.isInteger(Number(form.durationDays)) || Number(form.durationDays) <= 0)
      e.durationDays = 'Durasi harus bilangan bulat lebih dari 0 (hari).';
    return e;
  };

  const submit = (ev) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    save.begin();
    savePackage({
      ...(editingId ? { id: editingId } : {}),
      name: form.name.trim(),
      price: Number(form.price),
      durationDays: Number(form.durationDays),
    });
    save.succeed(() => setModal(false));
  };

  const toggleActive = (p) => {
    if (isPackageActive(p)) {
      const ok = window.confirm(
        `Nonaktifkan paket ${p.name}? Paket tidak bisa dipilih untuk aktivasi baru, tapi riwayat membership tetap tersimpan.`,
      );
      if (ok) setPackageActive(p.id, false);
    } else {
      setPackageActive(p.id, true);
    }
  };

  const remove = async (p) => {
    if (!window.confirm(`Hapus permanen paket ${p.name}? Tindakan ini tidak bisa dibatalkan.`)) return;
    const res = await deletePackage(p.id);
    if (!res.ok) window.alert(res.msg);
  };

  return (
    <>
      <div className="mb-4 flex sm:justify-end">
        <Button onClick={openNew} className="w-full sm:w-auto">
          + Paket baru
        </Button>
      </div>

      <div className="space-y-3 md:hidden">
        {data.packages.length === 0 && (
          <Card>
            <p className="text-sm text-muted">Belum ada paket.</p>
          </Card>
        )}
        {data.packages.map((p) => {
          const active = isPackageActive(p);
          return (
            <Card key={p.id} className={active ? '' : 'opacity-60'}>
              <div className="flex items-start justify-between gap-3">
                <p className="break-words font-display text-3xl uppercase leading-none text-text">{p.name}</p>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge status={active ? 'active' : 'inactive'} />
                  <button
                    type="button"
                    onClick={() => remove(p)}
                    aria-label={`Hapus paket ${p.name}`}
                    title="Hapus permanen"
                    className="flex h-7 w-7 items-center justify-center rounded-full text-muted transition hover:bg-danger/10 hover:text-danger"
                  >
                    <IconTrash />
                  </button>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-border pt-5">
                <div>
                  <p className="micro">Harga</p>
                  <p className="mt-1.5 text-sm text-text">{fmtRp(p.price)}</p>
                </div>
                <div>
                  <p className="micro">Durasi</p>
                  <p className="mt-1.5 text-sm text-text">{p.durationDays} hari</p>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <Button variant="secondary" onClick={() => openEdit(p)}>
                  Edit
                </Button>
                <Button variant={active ? 'secondary' : 'primary'} onClick={() => toggleActive(p)}>
                  {active ? 'Nonaktifkan' : 'Aktifkan'}
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="hidden overflow-hidden p-0 md:block">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className={TH}>Nama paket</th>
                <th className={TH}>Harga</th>
                <th className={TH}>Durasi</th>
                <th className={TH}>Status</th>
                <th className={TH}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {data.packages.length === 0 && (
                <tr>
                  <td className={`${TD} text-muted`} colSpan={5}>
                    Belum ada paket.
                  </td>
                </tr>
              )}
              {data.packages.map((p) => (
                <tr key={p.id} className={`border-t border-border ${isPackageActive(p) ? '' : 'opacity-60'}`}>
                  <td className={`${TD} font-semibold`}>{p.name}</td>
                  <td className={TD}>{fmtRp(p.price)}</td>
                  <td className={TD}>{p.durationDays} hari</td>
                  <td className={TD}>
                    <Badge status={isPackageActive(p) ? 'active' : 'inactive'} />
                  </td>
                  <td className={TD}>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-wider">
                      <button className="text-muted hover:text-lime" onClick={() => openEdit(p)}>
                        Edit
                      </button>
                      <button
                        className={isPackageActive(p) ? 'text-muted hover:text-danger' : 'text-muted hover:text-lime'}
                        onClick={() => toggleActive(p)}
                      >
                        {isPackageActive(p) ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(p)}
                        aria-label={`Hapus paket ${p.name}`}
                        title="Hapus permanen"
                        className="flex h-7 w-7 items-center justify-center rounded-full text-muted transition hover:bg-danger/10 hover:text-danger"
                      >
                        <IconTrash />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modal} title={editingId ? 'Edit paket' : 'Paket baru'} onClose={() => setModal(false)}>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Nama paket" error={errors.name}>
            <input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Harga (Rp)" error={errors.price}>
            <input
              type="number"
              min="0"
              className={inputCls}
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
            />
          </Field>
          <Field label="Durasi (hari)" error={errors.durationDays}>
            <input
              type="number"
              min="1"
              className={inputCls}
              value={form.durationDays}
              onChange={(e) => setForm({ ...form, durationDays: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" type="button" onClick={() => setModal(false)}>
              Batal
            </Button>
            <SaveButton state={save.state} />
          </div>
        </form>
      </Modal>
    </>
  );
}

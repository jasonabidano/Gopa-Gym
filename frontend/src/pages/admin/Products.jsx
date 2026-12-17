import { useEffect, useState } from 'react';
import { api, isApiConfigured } from '../../lib/api';
import { digitsOnly, fmtRp, withThousands } from '../../lib/utils';
import { Badge, Button, Card, Field, Modal, Notice, SaveButton, Select, TD, TH, inputCls, useSaveState } from '../../components/ui';

const KIND_OPTIONS = [
  { value: 'goods', label: 'Barang' },
  { value: 'visit', label: 'Tamu harian' },
];
const KIND_LABEL = { goods: 'Barang', visit: 'Tamu harian' };

const EMPTY = { name: '', kind: 'goods', unit: '', price: '' };

export default function Products() {
  const configured = isApiConfigured();
  const [products, setProducts] = useState({ loading: configured, error: '', list: [] });
  const [refresh, setRefresh] = useState(0);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saveError, setSaveError] = useState('');
  const save = useSaveState();

  useEffect(() => {
    if (!configured) return;
    const controller = new AbortController();
    api.products
      .list({ signal: controller.signal })
      .then((list) => setProducts({ loading: false, error: '', list }))
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setProducts({ loading: false, error: err.message, list: [] });
      });
    return () => controller.abort();
  }, [configured, refresh]);

  const openNew = () => {
    setEditing(null);
    setForm(EMPTY);
    setErrors({});
    setSaveError('');
    setModal(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setForm({ name: p.name, kind: p.kind, unit: p.unit || '', price: String(p.price) });
    setErrors({});
    setSaveError('');
    setModal(true);
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Nama produk wajib diisi.';
    if (form.price === '') e.price = 'Harga wajib diisi.';
    else if (Number(form.price) <= 0) e.price = 'Harga harus lebih dari 0.';
    else if (Number(form.price) % 1000 !== 0) e.price = 'Harga harus kelipatan Rp1.000.';
    return e;
  };

  const submit = (ev) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    setSaveError('');
    if (Object.keys(e).length) return;
    save.begin();
    const body = {
      name: form.name.trim(),
      kind: form.kind,
      unit: form.unit.trim(),
      price: Number(form.price),
    };
    let result;
    if (editing) result = api.products.update(editing.id, body);
    else result = api.products.create(body);
    result
      .then(() => {
        save.succeed(() => setModal(false));
        setRefresh(refresh + 1);
      })
      .catch((err) => {
        save.abort();
        setSaveError(err.message);
      });
  };

  const toggleActive = (p) => {
    let result;
    if (p.isActive) {
      const ok = window.confirm(
        `Nonaktifkan produk ${p.name}? Produk tidak bisa dipilih di Pemasukan lain, tapi riwayat penjualan tetap tersimpan.`,
      );
      if (!ok) return;
      result = api.products.deactivate(p.id);
    } else {
      // PUT harus bawa semua isian, kalau satuan gak ikut nanti jadi kosong
      const body = { name: p.name, kind: p.kind, unit: p.unit, price: p.price, isActive: true };
      result = api.products.update(p.id, body);
    }
    result.then(() => setRefresh(refresh + 1)).catch((err) => window.alert(err.message));
  };

  let listMessage = '';
  if (products.loading) listMessage = 'Memuat produk…';
  else if (products.error) listMessage = products.error;
  else if (products.list.length === 0) listMessage = 'Belum ada produk.';

  if (!configured) return <Notice>Kelola produk butuh koneksi backend (VITE_API_URL).</Notice>;

  return (
    <>
      <div className="mb-4 flex sm:justify-end">
        <Button onClick={openNew} className="w-full sm:w-auto">
          + Produk baru
        </Button>
      </div>

      <div className="space-y-3 md:hidden">
        {listMessage && (
          <Card>
            <p className="text-sm text-muted">{listMessage}</p>
          </Card>
        )}
        {products.list.map((p) => (
          <Card key={p.id} className={p.isActive ? '' : 'opacity-60'}>
            <div className="flex items-start justify-between gap-3">
              <p className="break-words font-display text-3xl uppercase leading-none text-text">{p.name}</p>
              <div className="shrink-0">
                <Badge status={p.isActive ? 'active' : 'inactive'} />
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-4 border-t border-border pt-5">
              <div>
                <p className="micro">Harga</p>
                <p className="mt-1.5 text-sm text-text">
                  {fmtRp(p.price)}
                  {p.unit && <span className="text-muted"> / {p.unit}</span>}
                </p>
              </div>
              <div>
                <p className="micro">Jenis</p>
                <p className="mt-1.5 text-sm text-text">{KIND_LABEL[p.kind]}</p>
              </div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Button variant="secondary" onClick={() => openEdit(p)}>
                Edit
              </Button>
              <Button variant={p.isActive ? 'secondary' : 'primary'} onClick={() => toggleActive(p)}>
                {p.isActive ? 'Nonaktifkan' : 'Aktifkan'}
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Card className="hidden overflow-hidden p-0 md:block">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className={TH}>Nama produk</th>
                <th className={TH}>Jenis</th>
                <th className={TH}>Harga</th>
                <th className={TH}>Status</th>
                <th className={TH}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {listMessage && (
                <tr>
                  <td className={`${TD} text-muted`} colSpan={5}>
                    {listMessage}
                  </td>
                </tr>
              )}
              {products.list.map((p) => (
                <tr key={p.id} className={`border-t border-border ${p.isActive ? '' : 'opacity-60'}`}>
                  <td className={`${TD} font-semibold`}>{p.name}</td>
                  <td className={TD}>{KIND_LABEL[p.kind]}</td>
                  <td className={TD}>
                    {fmtRp(p.price)}
                    {p.unit && <span className="text-muted"> / {p.unit}</span>}
                  </td>
                  <td className={TD}>
                    <Badge status={p.isActive ? 'active' : 'inactive'} />
                  </td>
                  <td className={TD}>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-wider">
                      <button type="button" className="text-muted hover:text-lime" onClick={() => openEdit(p)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className={p.isActive ? 'text-muted hover:text-danger' : 'text-muted hover:text-lime'}
                        onClick={() => toggleActive(p)}
                      >
                        {p.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modal} title={editing ? 'Edit produk' : 'Produk baru'} onClose={() => setModal(false)}>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Nama produk" error={errors.name}>
            <input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Jenis">
            <Select value={form.kind} onChange={(v) => setForm({ ...form, kind: v })} options={KIND_OPTIONS} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Harga (Rp)" error={errors.price}>
              <input
                type="text"
                inputMode="numeric"
                placeholder="0"
                className={inputCls}
                value={withThousands(form.price)}
                onChange={(e) => setForm({ ...form, price: digitsOnly(e.target.value) })}
              />
            </Field>
            <Field label="Satuan (opsional)">
              <input
                className={inputCls}
                placeholder="botol"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
              />
            </Field>
          </div>
          {saveError && <p className="text-sm text-danger">{saveError}</p>}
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

import { useEffect, useState } from 'react';
import { api, isApiConfigured } from '../../lib/api';
import { MEMBERSHIP_TYPE_LABEL, PAYMENT_METHODS, PAYMENT_METHOD_LABEL, digitsOnly, downloadCsv, fmtDate, fmtRp, today, withThousands } from '../../lib/utils';
import { Button, Card, Field, Notice, SaveButton, Select, TD, TH, inputCls, useSaveState } from '../../components/ui';

const EMPTY = { productId: '', quantity: '1', method: 'cash' };

const toRow = (t) => {
  if (t.type === 'membership') {
    return {
      id: t.id,
      member: t.membership.member.fullName,
      note: `${MEMBERSHIP_TYPE_LABEL[t.membership.type]} ${t.membership.package.name}`,
      method: t.method,
      amount: t.amount,
    };
  }
  return {
    id: t.id,
    member: 'Umum',
    note: t.items.map((item) => `${item.quantity}x ${item.name}`).join(', '),
    method: t.method,
    amount: t.amount,
  };
};

export default function Transactions() {
  const configured = isApiConfigured();
  const [products, setProducts] = useState({ loading: configured, error: '', list: [] });
  const [history, setHistory] = useState({ loading: configured, error: '', list: [] });
  const [refresh, setRefresh] = useState(0);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [filterDate, setFilterDate] = useState(today());
  const save = useSaveState();

  useEffect(() => {
    if (!configured) return;
    const controller = new AbortController();
    api.products
      .list({ activeOnly: true, signal: controller.signal })
      .then((list) => setProducts({ loading: false, error: '', list }))
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setProducts({ loading: false, error: err.message, list: [] });
      });
    return () => controller.abort();
  }, [configured]);

  useEffect(() => {
    if (!configured) return;
    setHistory({ loading: true, error: '', list: [] });
    const controller = new AbortController();
    api.transactions
      .listByDate(filterDate, { signal: controller.signal })
      .then((list) => setHistory({ loading: false, error: '', list }))
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setHistory({ loading: false, error: err.message, list: [] });
      });
    return () => controller.abort();
  }, [configured, filterDate, refresh]);

  const product = products.list.find((p) => p.id === form.productId);
  let nominal = '';
  if (product) nominal = withThousands(product.price * Number(form.quantity || 0));

  let productHint = 'Pilih produk';
  if (products.loading) productHint = 'Memuat produk…';
  else if (products.list.length === 0) productHint = 'Belum ada produk aktif';

  const validate = () => {
    const e = {};
    if (!form.productId) e.productId = 'Produk wajib dipilih.';
    if (!Number(form.quantity)) e.quantity = 'Jumlah minimal 1.';
    return e;
  };

  const submit = (ev) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    setSaved(false);
    setSaveError('');
    if (Object.keys(e).length) return;
    save.begin();
    const sale = {
      items: [{ productId: form.productId, quantity: Number(form.quantity) }],
      method: form.method,
    };
    api.sales
      .create(sale)
      .then(() => {
        setForm(EMPTY);
        setSaved(true);
        save.succeed();
        setRefresh(refresh + 1);
      })
      .catch((err) => {
        save.abort();
        setSaveError(err.message);
      });
  };

  // Yang dibatalin sama data lama dari buku gak dihitung, sama kayak di rekap
  const rows = history.list.filter((t) => !t.voided && !t.isBackfill).map(toRow);
  const total = rows.reduce((s, x) => s + x.amount, 0);

  let listMessage = '';
  if (history.loading) listMessage = 'Memuat transaksi…';
  else if (history.error) listMessage = history.error;
  else if (rows.length === 0) listMessage = 'Belum ada transaksi di tanggal ini.';

  const exportTransactions = () => {
    const header = ['Tanggal', 'Anggota', 'Catatan', 'Metode', 'Nominal'];
    const body = rows.map((t) => [filterDate, t.member, t.note, PAYMENT_METHOD_LABEL[t.method], t.amount]);
    downloadCsv(`transaksi-${today()}.csv`, [header, ...body]);
  };

  if (!configured) return <Notice>Pemasukan lain butuh koneksi backend (VITE_API_URL).</Notice>;

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <p className="micro">Pemasukan lain</p>
          <form onSubmit={submit} className="mt-4 space-y-3" noValidate>
            <Field label="Produk" error={errors.productId || products.error}>
              <Select
                value={form.productId}
                onChange={(v) => setForm({ ...form, productId: v })}
                options={[
                  { value: '', label: productHint },
                  ...products.list.map((p) => ({ value: p.id, label: `${p.name} · ${fmtRp(p.price)}` })),
                ]}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Jumlah" error={errors.quantity}>
                <input
                  type="text"
                  inputMode="numeric"
                  className={inputCls}
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: digitsOnly(e.target.value) })}
                />
              </Field>
              <Field label="Nominal (Rp)">
                <input type="text" readOnly placeholder="0" className={inputCls} value={nominal} />
              </Field>
            </div>
            <Field label="Metode">
              <Select
                value={form.method}
                onChange={(v) => setForm({ ...form, method: v })}
                options={PAYMENT_METHODS}
              />
            </Field>
            {saved && <p className="text-sm text-lime">Pemasukan berhasil dicatat.</p>}
            {saveError && <p className="text-sm text-danger">{saveError}</p>}
            <SaveButton state={save.state} label="Simpan pemasukan" className="w-full" />
          </form>
        </Card>

        <Card className="overflow-hidden p-0 lg:col-span-3">
          <div className="flex items-center justify-between gap-3 px-6 pt-6">
            <p className="micro whitespace-nowrap">Riwayat pembayaran</p>
            <Button variant="secondary" className="h-9 shrink-0 whitespace-nowrap px-4 text-xs" onClick={exportTransactions}>
              Ekspor CSV
            </Button>
          </div>

          <div className="mt-4 flex items-center gap-2 px-6">
            <input
              type="date"
              aria-label="Pilih tanggal"
              className={`${inputCls} h-9 min-w-0 flex-1 text-xs sm:w-auto sm:flex-none`}
              value={filterDate}
              onChange={(e) => e.target.value && setFilterDate(e.target.value)}
            />
          </div>

          <div className="mt-5 flex items-end justify-between gap-3 border-t border-border px-6 pt-5">
            <div className="min-w-0">
              <p className="micro whitespace-nowrap">Total {fmtDate(filterDate)}</p>
              <p className="mt-1.5 whitespace-nowrap font-display text-2xl leading-none text-lime sm:text-3xl">{fmtRp(total)}</p>
            </div>
            <p className="shrink-0 whitespace-nowrap pb-1 text-xs text-muted">{rows.length} transaksi</p>
          </div>

          <div className="mt-4 divide-y divide-border border-t border-border md:hidden">
            {listMessage && <p className="px-6 py-6 text-sm text-muted">{listMessage}</p>}
            {rows.map((t) => (
              <div key={t.id} className="flex items-start justify-between gap-3 px-6 py-4">
                <div className="min-w-0">
                  <p className="text-sm text-text">{t.member}</p>
                  <p className="mt-1 whitespace-nowrap text-xs text-muted">
                    {fmtDate(filterDate)} · {PAYMENT_METHOD_LABEL[t.method]}
                  </p>
                  {t.note && <p className="mt-1 truncate text-xs text-muted">{t.note}</p>}
                </div>
                <p className="shrink-0 whitespace-nowrap text-sm font-semibold text-text">{fmtRp(t.amount)}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 hidden overflow-x-auto md:block">
            <table className="w-full">
              <thead>
                <tr>
                  <th className={TH}>Tanggal</th>
                  <th className={TH}>Anggota</th>
                  <th className={TH}>Catatan</th>
                  <th className={TH}>Metode</th>
                  <th className={`${TH} text-right`}>Nominal</th>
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
                {rows.map((t) => (
                  <tr key={t.id} className="border-t border-border">
                    <td className={TD}>{fmtDate(filterDate)}</td>
                    <td className={TD}>{t.member}</td>
                    <td className={`${TD} text-muted`}>{t.note || '-'}</td>
                    <td className={TD}>{PAYMENT_METHOD_LABEL[t.method]}</td>
                    <td className={`${TD} text-right font-semibold`}>{fmtRp(t.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}

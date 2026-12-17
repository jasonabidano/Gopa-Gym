import { useState } from 'react';
import { useStore } from '../../lib/store';
import { isApiConfigured } from '../../lib/api';
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL, digitsOnly, downloadCsv, fmtDate, fmtRp, today, withThousands } from '../../lib/utils';
import { Button, Card, Field, SaveButton, Select, TD, TH, inputCls, useSaveState } from '../../components/ui';

const EMPTY = { amount: '', method: 'cash', date: today(), note: '' };

// Sesuai daftar harga gym, dipilih bukan diketik biar keterangannya seragam
const INCOME_CATEGORIES = [
  'Whey Protein (1 gelas)',
  'Whey Protein + Pisang',
  'Pisang',
  'Creatine',
  'BCAA',
  'Flimty',
  'Amino',
  'Oxy Burn',
  'Air Mineral 600 ml',
  'Air Mineral 1.500 ml',
];

export default function Transactions() {
  const { data, addTransaction } = useStore();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saved, setSaved] = useState(false);
  const [filterDate, setFilterDate] = useState(today());
  const save = useSaveState();

  const validate = () => {
    const e = {};
    if (!form.note.trim()) e.note = 'Keterangan wajib dipilih.';
    if (form.amount === '') e.amount = 'Nominal wajib diisi.';
    else if (!Number.isFinite(Number(form.amount)) || Number(form.amount) <= 0)
      e.amount = 'Nominal harus lebih dari 0.';
    else if (Number(form.amount) % 1000 !== 0) e.amount = 'Nominal harus kelipatan Rp1.000.';
    if (!form.date) e.date = 'Tanggal wajib diisi.';
    return e;
  };

  const submit = (ev) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    setSaved(false);
    if (Object.keys(e).length) return;
    save.begin();
    addTransaction({
      memberId: null,
      amount: Number(form.amount),
      method: form.method,
      paidAt: form.date,
      note: form.note.trim(),
    });
    setForm(EMPTY);
    setSaved(true);
    save.succeed();
  };

  const memberName = (id) => (id == null ? 'Umum' : data.members.find((m) => m.id === id)?.fullName ?? '-');
  const rows = [...data.transactions]
    .filter((t) => t.paidAt === filterDate)
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const total = rows.reduce((s, x) => s + x.amount, 0);

  const exportTransactions = () => {
    const header = ['Tanggal', 'Anggota', 'Catatan', 'Metode', 'Nominal'];
    const body = rows.map((t) => [t.paidAt, memberName(t.memberId), t.note || '', PAYMENT_METHOD_LABEL[t.method], t.amount]);
    downloadCsv(`transaksi-${today()}.csv`, [header, ...body]);
  };

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <p className="micro">Pemasukan lain</p>
          <form onSubmit={submit} className="mt-4 space-y-3" noValidate>
            <Field label="Keterangan" error={errors.note}>
              <Select
                value={form.note}
                onChange={(v) => setForm({ ...form, note: v })}
                options={[
                  { value: '', label: 'Pilih keterangan' },
                  ...INCOME_CATEGORIES.map((c) => ({ value: c, label: c })),
                ]}
              />
            </Field>
            <Field label="Nominal (Rp)" error={errors.amount}>
              <input
                type="text"
                inputMode="numeric"
                placeholder="0"
                className={inputCls}
                value={withThousands(form.amount)}
                onChange={(e) => setForm({ ...form, amount: digitsOnly(e.target.value) })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Metode">
                <Select
                  value={form.method}
                  onChange={(v) => setForm({ ...form, method: v })}
                  options={PAYMENT_METHODS}
                />
              </Field>
              <Field label="Tanggal" error={errors.date}>
                <input type="date" className={inputCls} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </Field>
            </div>
            {isApiConfigured() && (
              <p className="text-xs text-muted">Pemasukan lain belum disimpan ke server, hanya tersimpan di browser ini.</p>
            )}
            {saved && <p className="text-sm text-lime">Pemasukan berhasil dicatat.</p>}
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
            {rows.length === 0 && <p className="px-6 py-6 text-sm text-muted">Belum ada transaksi di tanggal ini.</p>}
            {rows.map((t) => (
              <div key={t.id} className="flex items-start justify-between gap-3 px-6 py-4">
                <div className="min-w-0">
                  <p className="text-sm text-text">{memberName(t.memberId)}</p>
                  <p className="mt-1 whitespace-nowrap text-xs text-muted">
                    {fmtDate(t.paidAt)} · {PAYMENT_METHOD_LABEL[t.method]}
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
                {rows.length === 0 && (
                  <tr>
                    <td className={`${TD} text-muted`} colSpan={5}>
                      Belum ada transaksi di tanggal ini.
                    </td>
                  </tr>
                )}
                {rows.map((t) => (
                  <tr key={t.id} className="border-t border-border">
                    <td className={TD}>{fmtDate(t.paidAt)}</td>
                    <td className={TD}>{memberName(t.memberId)}</td>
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

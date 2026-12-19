import { memo, useEffect, useMemo, useState } from 'react';
import { api, isApiConfigured } from '../lib/api';
import { Card, Select, Stat } from './ui';

// Sesuai spesifikasi di members-analytics/README.md
const WILAYAH_LIMIT = 12;
const PRIORITY_LIMIT = 20;

const SEGMEN = {
  'Loyalist (Peluang Tinggi)': 'bg-lime/[0.078] text-lime',
  'Potensial (Perlu Pengingat)': 'bg-pending/[0.078] text-pending',
  'Berisiko Churn (Butuh Promo)': 'bg-red-500/[0.078] text-red-400',
};

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const count = (v) => num(v).toLocaleString('id-ID');
const percent = (v) => `${Math.round(num(v))}%`;

const fmtUpdated = (iso) =>
  iso
    ? new Date(iso).toLocaleString('id-ID', {
        timeZone: 'Asia/Makassar',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

// Dihitung sekali per payload, bukan tiap render
const buildView = (payload) => {
  const tren = (payload.tren_bulanan ?? [])
    .map((t) => ({
      bulan: String(t.bulan ?? '-'),
      baru: num(t.member_baru),
      perpanjang: num(t.member_perpanjang),
      persen: t.tingkat_perpanjangan_persen,
    }))
    .sort((a, b) => a.bulan.localeCompare(b.bulan));
  const wilayah = [...(payload.demografi_wilayah ?? [])]
    .map((w) => ({ desa: w.desa ?? '-', jumlah: num(w.jumlah_member_unik ?? w.jumlah_transaksi) }))
    .sort((a, b) => b.jumlah - a.jumlah)
    .slice(0, WILAYAH_LIMIT);
  const pola = (payload.pola_mingguan_bayar ?? []).map((p) => {
    const periode = String(p.periode ?? '-');
    const m = periode.match(/^(.*?)\s*\((.*)\)$/);
    return {
      periode,
      nama: m ? m[1] : periode,
      rentang: m ? m[2] : '',
      jumlah: num(p.jumlah_transaksi),
    };
  });
  const prioritas = (payload.prioritas_follow_up_member ?? []).slice(0, PRIORITY_LIMIT);

  return {
    kpi: payload.kpi_ringkasan ?? {},
    prediksi: payload.prediksi_bulan_berikutnya ?? {},
    tren,
    wilayah,
    wilayahMax: Math.max(1, ...wilayah.map((w) => w.jumlah)),
    pola,
    prioritas,
  };
};

const Notice = ({ className = 'text-muted', children }) => (
  <Card>
    <p className="micro">Member Analytics</p>
    <p className={`mt-4 text-sm ${className}`}>{children}</p>
  </Card>
);

const Skeleton = () => (
  <div className="space-y-4 animate-pulse" aria-busy="true">
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-24 rounded-[14px] border border-hairline bg-secondary" />
      ))}
    </div>
    <div className="h-40 rounded-[14px] border border-hairline bg-secondary" />
    <div className="h-64 rounded-[14px] border border-hairline bg-secondary" />
  </div>
);

const BarRow = memo(function BarRow({ label, value, max, suffix = '' }) {
  const width = max ? Math.round((num(value) / max) * 100) : 0;
  return (
    <li className="grid grid-cols-[84px_1fr_auto] items-center gap-2 py-2 text-sm sm:grid-cols-[110px_1fr_auto] sm:gap-3">
      <span className="truncate text-muted">{label}</span>
      <div className="h-2 overflow-hidden rounded-full bg-dim/[0.06]">
        <div className="h-full rounded-full bg-lime" style={{ width: `${width}%` }} />
      </div>
      <span className="text-right text-text">
        {count(value)}
        {suffix}
      </span>
    </li>
  );
});

const BarList = memo(function BarList({ items, max, empty }) {
  if (!items.length) return <p className="mt-4 text-sm text-muted">{empty}</p>;
  return (
    <ul className="mt-4 divide-y divide-border">
      {items.map((item) => (
        <BarRow key={item.label} label={item.label} value={item.value} max={max} />
      ))}
    </ul>
  );
});

const Pola = memo(function Pola({ items }) {
  if (!items.length) return <p className="mt-4 text-sm text-muted">Belum ada data pola bayar.</p>;

  const total = items.reduce((s, p) => s + p.jumlah, 0);
  const top = items.reduce((a, b) => (b.jumlah > a.jumlah ? b : a));
  const max = Math.max(1, top.jumlah);

  return (
    <>
      <p className="mt-3 text-sm text-muted">
        Paling ramai: <span className="text-lime">{top.nama}</span> ({count(top.jumlah)} transaksi)
      </p>
      <ul className="mt-4 divide-y divide-border">
        {items.map((p) => {
          const share = total ? Math.round((p.jumlah / total) * 100) : 0;
          return (
            <li key={p.periode} className="py-3">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <p className="text-sm text-text">{p.nama}</p>
                  {p.rentang && <p className="text-xs text-muted">{p.rentang}</p>}
                </div>
                <p className="text-right text-sm text-text">
                  {count(p.jumlah)} <span className="text-xs text-muted">({share}%)</span>
                </p>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-dim/[0.06]">
                <div className="h-full rounded-full bg-lime" style={{ width: `${Math.round((p.jumlah / max) * 100)}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
});

const Kpis = memo(function Kpis({ kpi }) {
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      <Stat label="Member aktif" value={count(kpi.member_aktif_saat_ini)} />
      <Stat label="Member kedaluwarsa" value={count(kpi.member_kedaluwarsa)} />
      <Stat label="Total member unik" value={count(kpi.total_member_unik)} />
      <Stat label="Rata-rata transaksi/bulan" value={count(kpi.rata_rata_transaksi_bulanan)} />
    </div>
  );
});

const Prediksi = memo(function Prediksi({ prediksi }) {
  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="micro">Prediksi bulan depan</p>
        {prediksi.target_bulan && <p className="text-xs text-muted">Target {prediksi.target_bulan}</p>}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <p className="text-xs text-muted">Estimasi total member</p>
          <p className="font-display text-3xl text-lime">{count(prediksi.prediksi_total_member)}</p>
          <p className="text-xs text-muted">Tingkat perpanjang {percent(prediksi.prediksi_tingkat_perpanjangan_persen)}</p>
        </div>
        <div>
          <p className="text-xs text-muted">Perpanjang</p>
          <p className="font-display text-3xl">{count(prediksi.estimasi_member_perpanjang)}</p>
        </div>
        <div>
          <p className="text-xs text-muted">Baru</p>
          <p className="font-display text-3xl">{count(prediksi.estimasi_member_baru)}</p>
        </div>
        {prediksi.evaluasi_model && (
          <div title={`MAE ${prediksi.evaluasi_model.mae_forecast} · RMSE ${prediksi.evaluasi_model.rmse_forecast} · ROC-AUC ${prediksi.evaluasi_model.roc_auc_renewal}`}>
            <p className="text-xs text-muted">Akurasi model</p>
            <p className="text-sm text-text">ROC-AUC {num(prediksi.evaluasi_model.roc_auc_renewal).toFixed(3)}</p>
          </div>
        )}
      </div>
    </Card>
  );
});

const Tren = memo(function Tren({ tren }) {
  const [tahun, setTahun] = useState('');
  const [bulan, setBulan] = useState('');

  const years = useMemo(() => [...new Set(tren.map((t) => t.bulan.slice(0, 4)))].reverse(), [tren]);
  const tahunAktif = years.includes(tahun) ? tahun : years[0];
  const bulanList = useMemo(
    () => tren.filter((t) => t.bulan.startsWith(tahunAktif)).reverse(),
    [tren, tahunAktif],
  );
  const aktif = bulanList.find((t) => t.bulan === bulan) ?? bulanList[0];

  const yearOptions = useMemo(() => years.map((y) => ({ value: y, label: y })), [years]);
  const monthOptions = useMemo(() => bulanList.map((t) => ({ value: t.bulan, label: t.bulan })), [bulanList]);

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="micro">Tren bulanan: member baru vs perpanjang</p>
        {aktif && (
          <div className="flex w-full gap-2 sm:w-auto">
            <Select value={tahunAktif} onChange={(v) => { setTahun(v); setBulan(''); }} options={yearOptions} className="w-28 shrink-0" />
            <Select value={aktif.bulan} onChange={setBulan} options={monthOptions} className="min-w-0 flex-1 sm:w-40 sm:flex-none" />
          </div>
        )}
      </div>
      {aktif ? (
        <div className="mt-5">
          <p className="mb-1 flex justify-between text-xs text-muted">
            <span>{aktif.bulan}</span>
            <span>Perpanjang {percent(aktif.persen)}</span>
          </p>
          <ul>
            <BarRow label="Baru" value={aktif.baru} max={Math.max(1, aktif.baru, aktif.perpanjang)} />
            <BarRow label="Perpanjang" value={aktif.perpanjang} max={Math.max(1, aktif.baru, aktif.perpanjang)} />
          </ul>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted">Belum ada data tren.</p>
      )}
    </Card>
  );
});

const Prioritas = memo(function Prioritas({ prioritas }) {
  return (
    <Card>
      <p className="micro">Prioritas follow-up member</p>
      {prioritas.length ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wider text-muted">
                <th className="py-2 pr-4 font-semibold">Nama</th>
                <th className="py-2 pr-4 font-semibold">Desa</th>
                <th className="py-2 pr-4 font-semibold">Riwayat bayar</th>
                <th className="py-2 pr-4 font-semibold">Terakhir bayar</th>
                <th className="py-2 pr-4 font-semibold">Peluang perpanjang</th>
                <th className="py-2 font-semibold">Segmen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {prioritas.map((p, i) => (
                <tr key={`${p.nama}-${i}`}>
                  <td className="py-3 pr-4">{p.nama}</td>
                  <td className="py-3 pr-4 text-muted">{p.alamat ?? '-'}</td>
                  <td className="py-3 pr-4">{count(p.total_perpanjang)}x</td>
                  <td className="py-3 pr-4 text-muted">{p.terakhir_bayar ?? '-'}</td>
                  <td className="py-3 pr-4 text-lime">{percent(p.probabilitas_perpanjang_persen)}</td>
                  <td className="py-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs ${SEGMEN[p.segmen] ?? 'bg-dim/[0.04] text-faint'}`}>
                      {p.segmen ?? '-'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted">Belum ada daftar follow-up.</p>
      )}
    </Card>
  );
});

export default function MemberAnalytics() {
  const configured = isApiConfigured();
  const [state, setState] = useState({ loading: configured, error: '', result: null });

  useEffect(() => {
    if (!configured) return;
    const controller = new AbortController();
    api.analytics
      .dashboard({ signal: controller.signal })
      .then((result) => setState({ loading: false, error: '', result }))
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setState({ loading: false, error: err.message || 'Gagal memuat data analisis.', result: null });
      });
    return () => controller.abort();
  }, [configured]);

  const payload = useMemo(() => state.result?.payload ?? {}, [state.result]);
  const view = useMemo(() => buildView(payload), [payload]);
  const updated = useMemo(
    () => fmtUpdated(state.result?.updatedAt ?? payload.metadata?.generated_at),
    [state.result, payload],
  );

  if (!configured) return <Notice>Butuh koneksi backend (VITE_API_URL) untuk menampilkan data analisis.</Notice>;
  if (state.loading) return <Skeleton />;
  if (state.error) return <Notice className="text-red-400">{state.error}</Notice>;
  if (!Object.keys(payload).length) return <Notice>Data analitik belum tersedia, menunggu transaksi pertama.</Notice>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="micro">Member Analytics</p>
        {updated && <p className="text-xs text-muted">Terakhir diperbarui {updated} WITA</p>}
      </div>

      <Kpis kpi={view.kpi} />
      <Prediksi prediksi={view.prediksi} />

      <div className="grid gap-4 xl:grid-cols-2">
        <Tren tren={view.tren} />
        <Card>
          <p className="micro">Sebaran wilayah (top {WILAYAH_LIMIT} desa)</p>
          <BarList
            items={view.wilayah.map((w) => ({ label: w.desa, value: w.jumlah }))}
            max={view.wilayahMax}
            empty="Belum ada data wilayah."
          />
        </Card>
      </div>

      <Card>
        <p className="micro">Pola mingguan pembayaran</p>
        <Pola items={view.pola} />
      </Card>

      <Prioritas prioritas={view.prioritas} />
    </div>
  );
}

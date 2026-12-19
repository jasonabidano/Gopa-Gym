import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useStore } from '../../lib/store';
import { addDays, downloadCsv, fmtDate, fmtRp, isMemberActive, PAYMENT_METHOD_LABEL, today } from '../../lib/utils';
import { IconFilter } from '../../components/icons';
import { Button, Card, Stat, TabPanel, Tabs } from '../../components/ui';
import BusinessIntelligence from '../../components/BusinessIntelligence'

const MemberAnalytics = lazy(() => import('../../components/MemberAnalytics'));

const TABS = [
  { key: 'bi', label: 'Business Intelligence' },
  { key: 'member', label: 'Member Analytics' },
];

const PERIODS = [
  { key: 'week', label: 'Minggu ini', title: 'minggu ini' },
  { key: 'month', label: 'Bulan ini', title: 'bulan ini' },
  { key: 'year', label: 'Tahun ini', title: 'tahun ini' },
];

// Minggu dihitung dari Senin sampai hari ini
function periodRange(key, t) {
  if (key === 'week') {
    const dow = new Date(`${t}T00:00:00`).getDay();
    return { from: addDays(t, -((dow + 6) % 7)), to: t };
  }
  if (key === 'month') return { from: `${t.slice(0, 7)}-01`, to: t };
  return { from: `${t.slice(0, 4)}-01-01`, to: t };
}

export default function Analytics() {
  const { data } = useStore();
  const t = today();
  const [tab, setTab] = useState('bi');
  const [period, setPeriod] = useState('month');
  const [periodOpen, setPeriodOpen] = useState(false);
  const periodRef = useRef(null);
  const range = periodRange(period, t);

  useEffect(() => {
    if (!periodOpen) return;
    const onPointerDown = (e) => {
      if (periodRef.current && !periodRef.current.contains(e.target)) setPeriodOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setPeriodOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [periodOpen]);
  const inRange = (date) => date >= range.from && date <= range.to;
  const periodTitle = PERIODS.find((p) => p.key === period).title;
  const members = data.members.filter(isMemberActive);

  const memberName = (id) => (id == null ? 'Umum' : data.members.find((m) => m.id === id)?.fullName ?? '-');
  const transactions = data.transactions
    .filter((x) => inRange(x.paidAt))
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  const revenue = transactions.reduce((s, x) => s + x.amount, 0);

  const statusCount = { active: 0, expired: 0, none: 0 };
  members.forEach((m) => {
    const list = data.memberships.filter((x) => x.memberId === m.id);
    if (!list.length) statusCount.none++;
    else if (list.some((x) => x.endDate >= t)) statusCount.active++;
    else statusCount.expired++;
  });
  const totalMembers = members.length || 1;

  const pkgSales = data.packages
    .map((p) => ({
      name: p.name,
      count: data.memberships.filter((x) => x.packageId === p.id && inRange(x.startDate)).length,
    }))
    .sort((a, b) => b.count - a.count);

  const withAny = members.filter((m) => data.memberships.some((x) => x.memberId === m.id)).length;
  const renewed = members.filter((m) => data.memberships.filter((x) => x.memberId === m.id).length > 1).length;
  const renewalRate = withAny ? Math.round((renewed / withAny) * 100) : 0;

  const exportCsv = () => {
    const header = ['Tanggal', 'Anggota', 'Catatan', 'Metode', 'Nominal'];
    const body = transactions.map((x) => [
      x.paidAt,
      memberName(x.memberId),
      x.note || '',
      PAYMENT_METHOD_LABEL[x.method],
      x.amount,
    ]);
    downloadCsv(`analitik-${period}-${t}.csv`, [header, ...body]);
  };

  return (
    <>
      <Tabs tabs={TABS} value={tab} onChange={setTab} label="Bagian analisis" />

      <TabPanel id="bi" active={tab === 'bi'} className="mt-6">
        <BusinessIntelligence />
        
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative" ref={periodRef}>
            <button
              type="button"
              aria-label="Filter periode"
              aria-expanded={periodOpen}
              title={`Periode: ${periodTitle}`}
              onClick={() => setPeriodOpen((open) => !open)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-secondary text-muted transition hover:text-text"
            >
              <IconFilter size={16} />
            </button>
            {periodOpen && (
              <div className="absolute left-0 top-[44px] z-30 w-40 rounded-xl border border-line bg-secondary p-1.5 shadow-xl shadow-black/40">
                {PERIODS.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => {
                      setPeriod(p.key);
                      setPeriodOpen(false);
                    }}
                    aria-pressed={period === p.key}
                    className={`flex w-full items-center rounded-lg px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider transition ${
                      period === p.key ? 'bg-lime/10 text-lime' : 'text-muted hover:text-text'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <Button variant="secondary" size="sm" onClick={exportCsv} className="ml-auto">
            Ekspor CSV
          </Button>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Stat
            label={`Pendapatan ${periodTitle}`}
            value={fmtRp(revenue)}
            hint={`${transactions.length} transaksi · ${fmtDate(range.from)} – ${fmtDate(range.to)}`}
          />
          <Stat label="Tingkat perpanjangan" value={`${renewalRate}%`} hint={`${renewed} dari ${withAny} anggota`} />
          <Stat
            label="Membership aktif"
            value={statusCount.active}
            hint={`${Math.round((statusCount.active / totalMembers) * 100)}% dari anggota`}
          />
        </div>

        <div className="mt-4">
          <Card>
            <p className="micro">Paket terlaris {periodTitle}</p>
            <ul className="mt-5 divide-y divide-border">
              {pkgSales.map((p) => (
                <li key={p.name} className="flex justify-between py-3 text-sm">
                  <span>{p.name}</span>
                  <span className="text-lime">{p.count} transaksi</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </TabPanel>

      <TabPanel id="member" active={tab === 'member'} className="mt-6">
        <Suspense fallback={null}>
          <MemberAnalytics />
        </Suspense>
      </TabPanel>
    </>
  );
}

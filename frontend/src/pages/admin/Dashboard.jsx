import { Link } from 'react-router-dom';
import { useStore } from '../../lib/store';
import { addDays, currentMembership, fmtRp, initials, isMemberActive, statusOf, today } from '../../lib/utils';
import { IconTrend } from '../../components/icons';

const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MIX_COLORS = ['rgb(var(--lime))', 'rgb(var(--mix-2))', 'rgb(var(--mix-3))'];

const STATUS = {
  active: ['Aktif', 'bg-lime/[0.078] text-lime', 'bg-lime'],
  pending: ['Menunggu', 'bg-pending/[0.078] text-pending', 'bg-pending'],
  expired: ['Kedaluwarsa', 'bg-dim/[0.04] text-faint', 'bg-faint'],
  none: ['Belum ada', 'bg-dim/[0.04] text-faint', 'bg-faint'],
};

const pctChange = (now, before) => (before ? ((now - before) / before) * 100 : now ? 100 : 0);
const fmtDelta = (n) => `${n >= 0 ? '+' : ''}${(Number.isFinite(n) ? n : 0).toFixed(1)}%`;

function Panel({ className = '', children }) {
  return (
    <section className={`relative rounded-[14px] border border-hairline bg-secondary p-5 sm:p-6 ${className}`}>
      {children}
    </section>
  );
}

function Label({ children, className = '' }) {
  return (
    <p
      className={`text-[9.5px] font-semibold uppercase leading-[11px] tracking-[1.2px] text-faint ${className}`}
    >
      {children}
    </p>
  );
}

function Kpi({ label, value, valueSize = 34, delta, note }) {
  return (
    <Panel className="h-[128px]">
      <div>
        <Label>{label}</Label>
        <p
          className="mt-2 truncate pr-10 font-display leading-none text-text"
          style={{ fontSize: valueSize }}
        >
          {value}
        </p>
      </div>
      <IconTrend className="absolute right-3.5 top-6 text-lime" />
      {delta && (
        <div className="absolute bottom-5 left-5 flex items-center gap-5">
          <span className="flex h-5 items-center rounded-full bg-lime/[0.078] px-2 text-[9px] font-semibold leading-none text-lime">
            {delta}
          </span>
          <span className="text-[9px] leading-none text-faint">{note}</span>
        </div>
      )}
    </Panel>
  );
}

function StatusPill({ status }) {
  const [label, cls, dot] = STATUS[status] || STATUS.none;
  return (
    <span
      className={`inline-flex h-5 w-fit items-center gap-[5px] whitespace-nowrap rounded-full px-[10px] text-[8.5px] font-semibold leading-none ${cls}`}
    >
      <span className={`h-[5px] w-[5px] rounded-full ${dot}`} />
      {label}
    </span>
  );
}

export default function AdminDashboard() {
  const { data } = useStore();
  const t = today();
  const month = t.slice(0, 7);
  const prevEnd = addDays(`${month}-01`, -1);
  const prevMonth = prevEnd.slice(0, 7);

  // Anggota nonaktif tidak dihitung di statistik anggota. Pendapatan tetap dari semua transaksi.
  const members = data.members.filter(isMemberActive);
  const memberIds = new Set(members.map((m) => m.id));

  const current = new Map(
    members.map((m) => [m.id, currentMembership(data.memberships, m.id)]),
  );
  const statuses = members.map((m) => statusOf(data.memberships, m.id));
  const count = (s) => statuses.filter((x) => x === s).length;
  const total = members.length;
  const active = count('active');

  const checkinsByDate = new Map();
  for (const a of data.attendance) checkinsByDate.set(a.date, (checkinsByDate.get(a.date) || 0) + 1);
  const checkinsOn = (date) => checkinsByDate.get(date) || 0;

  const revenueMonth = data.transactions
    .filter((x) => x.paidAt.startsWith(month))
    .reduce((sum, x) => sum + x.amount, 0);
  const revenuePrev = data.transactions
    .filter((x) => x.paidAt.startsWith(prevMonth))
    .reduce((sum, x) => sum + x.amount, 0);

  const newThis = members.filter((m) => m.joinedAt?.startsWith(month)).length;
  const newPrev = members.filter((m) => m.joinedAt?.startsWith(prevMonth)).length;
  const activeThen = new Set(
    data.memberships
      .filter((m) => memberIds.has(m.memberId) && m.startDate <= prevEnd && m.endDate >= prevEnd)
      .map((m) => m.memberId),
  ).size;

  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(t, i - 6);
    return { date, label: WEEKDAYS[new Date(`${date}T00:00:00`).getDay()], count: checkinsOn(date) };
  });
  const weekTotal = week.reduce((s, d) => s + d.count, 0);
  const weekPrev = Array.from({ length: 7 }, (_, i) => checkinsOn(addDays(t, i - 13))).reduce(
    (s, n) => s + n,
    0,
  );
  const peak = Math.max(0, ...week.map((d) => d.count));
  const barHeight = (n) => (n > 0 ? Math.max(6, (n / Math.max(1, peak)) * 118) : 0);

  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(new Date().getFullYear(), new Date().getMonth() - (5 - i), 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const value = data.transactions.filter((x) => x.paidAt.startsWith(key)).reduce((s, x) => s + x.amount, 0);
    return { key, label: d.toLocaleDateString('id-ID', { month: 'short' }), value };
  });
  const maxRevenue = Math.max(1, ...months.map((m) => m.value));

  const recent = [...data.attendance]
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
    .slice(0, 5);

  const planOf = (memberId) => {
    const pkgId = current.get(memberId)?.packageId;
    return data.packages.find((p) => p.id === pkgId)?.name ?? '—';
  };

  const statusSegments = [
    { label: 'Aktif', count: count('active'), color: MIX_COLORS[0] },
    { label: 'Kedaluwarsa', count: count('expired'), color: MIX_COLORS[1] },
    { label: 'Belum punya membership', count: count('none'), color: MIX_COLORS[2] },
  ];
  let donutAt = 0;
  const donut = statusSegments
    .map((s) => {
      const from = donutAt;
      donutAt += total ? (s.count / total) * 100 : 0;
      return `${s.color} ${from}% ${donutAt}%`;
    })
    .join(', ');

  const checkins = recent.map((a) => {
    const m = data.members.find((x) => x.id === a.memberId);
    return {
      id: a.id,
      member: m,
      name: m?.fullName ?? '—',
      plan: m ? planOf(m.id) : '—',
      time: a.time.slice(0, 5),
      status: m ? statusOf(data.memberships, m.id) : 'none',
    };
  });

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Total anggota"
          value={total.toLocaleString('en-US')}
          delta={fmtDelta(pctChange(newThis, newPrev))}
          note="vs bulan lalu"
        />
        <Kpi
          label="Anggota aktif"
          value={active.toLocaleString('en-US')}
          delta={fmtDelta(pctChange(active, activeThen))}
          note="dari total"
        />
        <Kpi
          label="Check-in hari ini"
          value={checkinsOn(t).toLocaleString('en-US')}
          delta={fmtDelta(pctChange(checkinsOn(t), checkinsOn(addDays(t, -1))))}
          note="sejak 00:00"
        />
        <Kpi
          label="Pendapatan bulan ini"
          value={fmtRp(revenueMonth)}
          valueSize={30}
          delta={fmtDelta(pctChange(revenueMonth, revenuePrev))}
          note="vs bulan lalu"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.926fr)_minmax(0,1fr)]">
        <Panel className="xl:h-[300px]">
          <Label>Check-in minggu ini</Label>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="font-display text-[30px] leading-[30px] text-text">
              {weekTotal.toLocaleString('en-US')}
            </p>
            <p className="text-[9px] font-semibold leading-none text-lime">
              {fmtDelta(pctChange(weekTotal, weekPrev))} vs minggu lalu
            </p>
          </div>

          <div className="mt-6 grid grid-cols-7 gap-2 sm:gap-3">
            {week.map((d) => (
              <div key={d.date} className="flex flex-col items-center gap-2">
                <div className="flex h-[120px] w-full items-end">
                  <div
                    className={`w-full rounded-md ${d.count > 0 && d.count === peak ? 'bg-lime' : 'bg-bar'}`}
                    style={{ height: barHeight(d.count) }}
                  />
                </div>
                <p
                  className={`text-center text-[8.5px] leading-none tracking-[0.8px] ${
                    d.count > 0 && d.count === peak ? 'text-lime' : 'text-faint'
                  }`}
                >
                  {d.label}
                </p>
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="xl:h-[300px]">
          <Label>Pendapatan 6 bulan</Label>
          <div className="mt-6 grid grid-cols-6 gap-2 sm:gap-3">
            {months.map((m) => (
              <div key={m.key} className="flex flex-col items-center gap-2">
                <p className="h-3 truncate text-center text-[9px] text-muted">
                  {m.value ? Math.round(m.value / 1000).toLocaleString('id-ID') + 'rb' : ''}
                </p>
                <div className="flex h-[150px] w-full items-end">
                  <div
                    className={`w-full rounded-t-md ${m.key === month ? 'bg-lime' : 'bg-bar'}`}
                    style={{ height: m.value ? Math.max(4, (m.value / maxRevenue) * 150) : 0 }}
                  />
                </div>
                <p className="text-center text-[9px] tracking-[0.8px] text-faint">{m.label}</p>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.926fr)_minmax(0,1fr)]">
        <Panel className="xl:h-[300px]">
          <div className="flex items-center justify-between gap-4">
            <Label>Check-in terbaru</Label>
            <Link to="/admin/attendance" className="text-[9.5px] font-semibold leading-none text-lime">
              Lihat semua&nbsp;&nbsp;→
            </Link>
          </div>

          {checkins.length === 0 && <p className="mt-6 text-[10.5px] text-faint">Belum ada check-in.</p>}

          <ul className="mt-4 space-y-3 md:hidden">
            {checkins.map((c) => (
              <li key={c.id} className="flex items-center gap-3 border-t border-hairline pt-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-chip text-[9px] font-semibold text-text">
                  {initials(c.member?.fullName ?? '?')}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-text">{c.name}</p>
                  <p className="truncate text-[11px] text-muted">
                    {c.plan} · {c.time}
                  </p>
                </div>
                <StatusPill status={c.status} />
              </li>
            ))}
          </ul>

          {checkins.length > 0 && (
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[480px]">
                <thead>
                  <tr>
                    {['Anggota', 'Paket', 'Waktu', 'Status'].map((h) => (
                      <th
                        key={h}
                        className="pb-3 text-left text-[8.5px] font-semibold uppercase leading-none tracking-[1px] text-faint"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {checkins.map((c) => (
                    <tr key={c.id} className="border-t border-hairline">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-chip text-[8.5px] font-semibold text-text">
                            {initials(c.member?.fullName ?? '?')}
                          </span>
                          <span className="truncate text-[10.5px] font-medium text-text">{c.name}</span>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-[10px] text-muted">{c.plan}</td>
                      <td className="py-3 pr-4 text-[10px] text-muted">{c.time}</td>
                      <td className="py-3">
                        <StatusPill status={c.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel className="xl:h-[300px]">
          <Label>Status membership</Label>
          <div className="mt-6 flex flex-col items-center gap-5 sm:flex-row sm:gap-7">
            <div className="relative h-[120px] w-[120px] shrink-0 rounded-full" style={{ background: total ? `conic-gradient(${donut})` : 'rgb(var(--chip))' }}>
              <div className="absolute inset-[22px] flex flex-col items-center justify-center rounded-full bg-secondary">
                <p className="font-display text-[22px] leading-none text-text">{total.toLocaleString('en-US')}</p>
                <p className="mt-1 text-[8.5px] uppercase tracking-[1px] text-faint">anggota</p>
              </div>
            </div>
            <div className="w-full min-w-0 flex-1 space-y-3 sm:space-y-[14px]">
              {statusSegments.map((s) => (
                <div key={s.label} className="flex items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} />
                  <p className="min-w-0 truncate text-xs text-text sm:text-[11px]">{s.label}</p>
                  <p className="ml-auto shrink-0 font-display text-[15px] leading-[15px] text-text">{s.count}</p>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

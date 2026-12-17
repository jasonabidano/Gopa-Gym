import { Link } from 'react-router-dom';
import { useStore } from '../../lib/store';
import {
  MEMBERSHIP_TYPE_LABEL,
  currentMembership,
  daysBetween,
  downloadCsv,
  fmtDate,
  fmtRp,
  statusOf,
  today,
} from '../../lib/utils';
import { Avatar, Badge, Button, Card, PageHeader } from '../../components/ui';

export default function MemberHome() {
  const { data, session } = useStore();
  const member = data.members.find((m) => m.id === session.memberId);
  if (!member) return <p className="text-muted">Data member tidak ditemukan.</p>;

  const t = today();
  const status = statusOf(data.memberships, member.id);
  const cur = currentMembership(data.memberships, member.id);
  const pkg = cur && data.packages.find((p) => p.id === cur.packageId);
  const lastCheckin = data.attendance
    .filter((a) => a.memberId === member.id)
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))[0];
  const history = data.memberships
    .filter((m) => m.memberId === member.id)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));

  const paymentOf = (h) =>
    data.transactions.find((x) => x.memberId === member.id && x.paidAt === h.startDate);

  const exportHistory = () => {
    const rows = [
      ['Jenis', 'Paket', 'Mulai', 'Berakhir', 'Pembayaran'],
      ...history.map((h) => {
        const p = data.packages.find((x) => x.id === h.packageId);
        const pay = paymentOf(h);
        return [MEMBERSHIP_TYPE_LABEL[h.type], p?.name ?? '-', h.startDate, h.endDate, pay ? pay.amount : ''];
      }),
    ];
    downloadCsv(`riwayat-membership-${member.memberCode}-${t}.csv`, rows);
  };

  return (
    <>
      <PageHeader title="Dashboard" subtitle={`Selamat datang, ${member.fullName}`} />

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="md:col-span-2">
          <div className="flex items-center gap-5">
            <Avatar name={member.fullName} photo={member.photoUrl} size="h-20 w-20" />
            <div>
              <p className="font-display text-4xl uppercase leading-none">{member.fullName}</p>
              <p className="mt-2 text-sm text-muted">
                Kode {member.memberCode} · {member.phone}
              </p>
            </div>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div>
              <p className="micro">Status</p>
              <div className="mt-2">
                <Badge status={status} />
              </div>
            </div>
            <div>
              <p className="micro">Paket</p>
              <p className="mt-2 text-text">{pkg ? pkg.name : '-'}</p>
            </div>
            <div>
              <p className="micro">Berlaku sampai</p>
              <p className="mt-2 text-text">{cur ? fmtDate(cur.endDate) : '-'}</p>
              {status === 'active' && (
                <p className="text-xs text-lime">{daysBetween(t, cur.endDate)} hari lagi</p>
              )}
            </div>
          </div>
        </Card>

        <Card className="flex flex-col justify-between">
          <div>
            <p className="micro">Check-in terakhir</p>
            <p className="mt-3 font-display text-4xl text-text">
              {lastCheckin ? fmtDate(lastCheckin.date) : '-'}
            </p>
            {lastCheckin && <p className="text-sm text-muted">Pukul {lastCheckin.time.slice(0, 5)}</p>}
          </div>
          <Link to="/member/barcode" className="mt-6">
            <Button className="w-full">Tampilkan barcode</Button>
          </Link>
        </Card>
      </div>

      <Card className="mt-4 p-0">
        <div className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
          <p className="micro">Riwayat membership</p>
          <Button variant="secondary" className="h-9 px-4 text-xs" onClick={exportHistory}>
            Ekspor CSV
          </Button>
        </div>
        {history.length === 0 && <p className="px-6 py-5 text-sm text-muted">Belum ada riwayat membership.</p>}
        <ul className="divide-y divide-border">
          {history.map((h) => {
            const p = data.packages.find((x) => x.id === h.packageId);
            const pay = paymentOf(h);
            return (
              <li key={h.id} className="flex items-center justify-between gap-4 px-6 py-4">
                <div className="min-w-0">
                  <p className="truncate text-sm text-text">
                    {p?.name ?? '-'} <span className="text-muted">· {MEMBERSHIP_TYPE_LABEL[h.type]}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {fmtDate(h.startDate)} – {fmtDate(h.endDate)}
                  </p>
                </div>
                <p className="shrink-0 text-sm text-text">{pay ? fmtRp(pay.amount) : '-'}</p>
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}

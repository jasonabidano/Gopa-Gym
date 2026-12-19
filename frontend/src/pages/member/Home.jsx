import { useState } from 'react';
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
import ChangePasswordModal from '../../components/ChangePasswordModal';

export default function MemberHome() {
  const { data, session, changePassword } = useStore();
  const [passwordOpen, setPasswordOpen] = useState(false);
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

  const remainingDays = cur ? Math.max(0, daysBetween(t, cur.endDate)) : 0;
  const totalDays = cur
    ? Math.max(1, pkg?.durationDays ?? daysBetween(cur.startDate, cur.endDate) + 1)
    : 1;
  const progress = cur ? Math.min(100, Math.round((remainingDays / totalDays) * 100)) : 0;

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

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <Avatar name={member.fullName} photo={member.photoUrl} size="h-20 w-20" />
            <div className="min-w-0">
              <p className="break-words font-display text-3xl uppercase leading-none sm:text-4xl">
                {member.fullName}
              </p>
              <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                <span>Kode {member.memberCode}</span>
                <span aria-hidden="true" className="text-faint">·</span>
                <span>{member.phone}</span>
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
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
                <p className="text-xs text-lime">{remainingDays} hari lagi</p>
              )}
            </div>
          </div>

          {cur && (
            <div className="mt-6 rounded-xl border border-border bg-secondary p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-muted">Masa aktif membership</span>
                <span className={status === 'active' ? 'text-lime' : 'text-muted'}>
                  {status === 'active' ? `${remainingDays} dari ${totalDays} hari tersisa` : 'Sudah berakhir'}
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-base">
                <div
                  className="h-full rounded-full bg-lime transition-[width] duration-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-muted">
                {fmtDate(cur.startDate)} – {fmtDate(cur.endDate)}
              </p>
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="flex flex-col justify-between">
            <div>
              <p className="micro">Check-in terakhir</p>
              {lastCheckin ? (
                <>
                  <p className="mt-3 font-display text-4xl text-text">{fmtDate(lastCheckin.date)}</p>
                  <p className="text-sm text-muted">Pukul {lastCheckin.time.slice(0, 5)}</p>
                </>
              ) : (
                <>
                  <p className="mt-3 font-display text-2xl uppercase text-muted">Belum ada</p>
                  <p className="mt-1 text-sm text-muted">Tunjukkan QR code saat datang ke gym.</p>
                </>
              )}
            </div>
            <Link to="/member/barcode" className="mt-6">
              <Button className="w-full">Tampilkan QR code</Button>
            </Link>
          </Card>

          <Card>
            <p className="micro">Keamanan akun</p>
            <p className="mt-2 text-sm text-muted">
              Ganti password akun member Anda secara berkala agar tetap aman.
            </p>
            <Button variant="secondary" className="mt-4 w-full" onClick={() => setPasswordOpen(true)}>
              Ganti password
            </Button>
          </Card>
        </div>
      </div>

      <Card className="mt-4 p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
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
              <li
                key={h.id}
                className="flex flex-col gap-2 px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm text-text">{p?.name ?? '-'}</p>
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
                      {MEMBERSHIP_TYPE_LABEL[h.type]}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {fmtDate(h.startDate)} – {fmtDate(h.endDate)}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-semibold text-text sm:text-right">
                  {pay ? fmtRp(pay.amount) : '-'}
                </p>
              </li>
            );
          })}
        </ul>
      </Card>

      <ChangePasswordModal
        open={passwordOpen}
        onClose={() => setPasswordOpen(false)}
        onSubmit={changePassword}
      />
    </>
  );
}

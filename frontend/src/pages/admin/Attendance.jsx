import { useState } from 'react';
import { useStore } from '../../lib/store';
import { fmtDate } from '../../lib/utils';
import { IconSearch } from '../../components/icons';
import { Avatar, Button, Card, TD, TH, inputCls } from '../../components/ui';

export default function Attendance() {
  const { data } = useStore();
  const [date, setDate] = useState('');
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');

  const memberOf = (id) => data.members.find((m) => m.id === id);
  const term = search.trim().toLowerCase();

  const rows = data.attendance
    .filter((a) => {
      if (date && a.date !== date) return false;
      if (!term) return true;
      const m = memberOf(a.memberId);
      return !!m && [m.fullName, m.memberCode].some((v) => v.toLowerCase().includes(term));
    })
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));

  const submit = (ev) => {
    ev.preventDefault();
    setSearch(draft);
  };

  const reset = () => {
    setDate('');
    setDraft('');
    setSearch('');
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          type="date"
          aria-label="Filter tanggal"
          className={`${inputCls} w-full sm:w-auto`}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <form onSubmit={submit} className="flex w-full gap-2 sm:w-80">
          <input
            className={`${inputCls} min-w-0 flex-1`}
            placeholder="Cari nama atau kode anggota"
            aria-label="Cari anggota"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button type="submit" className="shrink-0">
            <IconSearch size={14} />
            Cari
          </Button>
        </form>
        {(date || search) && (
          <button
            type="button"
            className="text-xs font-semibold uppercase tracking-wider text-muted hover:text-lime"
            onClick={reset}
          >
            Reset filter
          </button>
        )}
      </div>

      <Card className="overflow-hidden p-0">
        {rows.length === 0 && <p className="px-6 py-5 text-sm text-muted">Tidak ada data kehadiran.</p>}
        <ul className="divide-y divide-border md:hidden">
          {rows.map((a) => {
            const m = memberOf(a.memberId);
            return (
              <li key={a.id} className="flex items-center gap-3 px-5 py-3.5">
                <Avatar name={m?.fullName ?? '?'} photo={m?.photoUrl} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-text">{m?.fullName ?? '-'}</p>
                  <p className="mt-1 text-xs text-muted">
                    {m?.memberCode ?? '-'} · {fmtDate(a.date)}, {a.time.slice(0, 5)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full">
            <thead>
              <tr>
                <th className={TH}>Tanggal</th>
                <th className={TH}>Waktu</th>
                <th className={TH}>Anggota</th>
                <th className={TH}>Kode</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td className={`${TD} text-muted`} colSpan={4}>
                    Tidak ada data kehadiran.
                  </td>
                </tr>
              )}
              {rows.map((a) => {
                const m = memberOf(a.memberId);
                return (
                  <tr key={a.id} className="border-t border-border">
                    <td className={TD}>{fmtDate(a.date)}</td>
                    <td className={TD}>{a.time.slice(0, 5)}</td>
                    <td className={TD}>
                      <div className="flex items-center gap-3">
                        <Avatar name={m?.fullName ?? '?'} photo={m?.photoUrl} />
                        {m?.fullName ?? '-'}
                      </div>
                    </td>
                    <td className={`${TD} text-muted`}>{m?.memberCode ?? '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

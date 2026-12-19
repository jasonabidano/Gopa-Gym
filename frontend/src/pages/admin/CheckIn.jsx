import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { useStore } from '../../lib/store';
import { daysBetween, fmtDate, isMemberActive, today } from '../../lib/utils';
import { Avatar, Badge, Button, Card, Field, Notice, Select, TD, TH, inputCls } from '../../components/ui';

function cameraErrorText(err) {
  const msg = String(err?.name || err?.message || err || '');
  if (/NotAllowed|Permission|denied/i.test(msg)) {
    return 'Izin kamera ditolak. Izinkan akses kamera di pengaturan browser, lalu coba lagi.';
  }
  if (/NotFound|Overconstrained|not found|no camera/i.test(msg)) {
    return 'Kamera tidak ditemukan. Coba ganti ke kamera depan atau belakang.';
  }
  return 'Kamera tidak bisa dibuka. Pastikan aplikasi dibuka lewat https.';
}

export default function CheckIn() {
  const { data, lookupMember, checkIn, deleteAttendance } = useStore();
  const [code, setCode] = useState('');
  const [manualId, setManualId] = useState('');
  const [result, setResult] = useState(null);
  const [found, setFound] = useState(null); // anggota hasil scan yang menunggu konfirmasi petugas
  const [cameraOn, setCameraOn] = useState(false);
  const [facing, setFacing] = useState('environment');
  const [cameraStatus, setCameraStatus] = useState('');
  const [cameraError, setCameraError] = useState('');
  const containerRef = useRef(null);
  const scannerRef = useRef(null);
  const lastScanRef = useRef({ value: '', at: 0 });

  // Langkah 1: scan atau cari anggota. Belum tercatat, data dan foto tampil untuk dicocokkan.
  const run = async (value, memberId) => {
    if (!value || !value.trim()) {
      setResult({ ok: false, msg: 'Masukkan kode QR/barcode anggota.' });
      return null;
    }
    const res = await lookupMember(value, memberId);
    if (!res.ok) {
      setFound(null);
      setResult(res);
      return res;
    }
    setResult(null);
    setFound(res);
    setCode('');
    return res;
  };

  // Langkah 2: petugas menyatakan wajah cocok, kehadiran disimpan.
  const confirm = async () => {
    const res = await checkIn(found.raw, found.memberId);
    setResult(res);
    setFound(null);
  };

  const reject = () => {
    setResult({ ok: false, msg: `Check-in ${found.member.fullName} dibatalkan: wajah tidak cocok dengan foto.` });
    setFound(null);
  };

  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    if (!cameraOn) return undefined;
    const container = containerRef.current;
    if (!container) return undefined;

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Kamera hanya bisa dipakai di https atau localhost.');
      setCameraOn(false);
      return undefined;
    }

    let cancelled = false;
    const host = document.createElement('div');
    host.id = `qr-camera-${Date.now()}`;
    container.appendChild(host);
    const scanner = new Html5Qrcode(host.id, false);
    scannerRef.current = scanner;
    setCameraStatus('Meminta izin kamera…');

    scanner
      .start(
        { facingMode: facing },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decoded) => {
          const now = Date.now();
          const last = lastScanRef.current;
          if (decoded === last.value && now - last.at < 3000) return;
          lastScanRef.current = { value: decoded, at: now };
          runRef.current(decoded).then((res) => {
            if (res?.ok) setCameraOn(false);
          });
        },
        () => {},
      )
      .then(() => {
        if (!cancelled) setCameraStatus('Kamera aktif. Arahkan ke QR anggota.');
      })
      .catch((err) => {
        if (cancelled) return;
        setCameraStatus('');
        setCameraError(cameraErrorText(err));
        setCameraOn(false);
      });

    return () => {
      cancelled = true;
      scannerRef.current = null;
      setCameraStatus('');
      scanner
        .stop()
        .catch(() => {})
        .finally(() => {
          try {
            scanner.clear();
          } catch {
          }
          host.remove();
        });
    };
  }, [cameraOn, facing]);

  const t = today();
  const todays = data.attendance
    .filter((a) => a.date === t)
    .sort((a, b) => b.time.localeCompare(a.time));
  const memberOf = (id) => data.members.find((m) => String(m.id) === String(id));

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="space-y-6 lg:col-span-2">
          <div className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="micro">Scan kamera</p>
              <div className="flex flex-wrap gap-2 sm:justify-end">
                {cameraOn && (
                  <Button
                    variant="secondary"
                    className="h-9 px-4"
                    onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
                  >
                    {facing === 'environment' ? 'Kamera depan' : 'Kamera belakang'}
                  </Button>
                )}
                <Button
                  variant={cameraOn ? 'secondary' : 'primary'}
                  className="h-9 px-4"
                  onClick={() => {
                    setCameraError('');
                    setCameraOn((on) => !on);
                  }}
                >
                  {cameraOn ? 'Matikan kamera' : 'Nyalakan kamera'}
                </Button>
              </div>
            </div>
            <div
              ref={containerRef}
              className={`mx-auto w-full max-w-[320px] overflow-hidden rounded-xl bg-black ${cameraOn ? '' : 'hidden'}`}
            />
            {cameraOn && cameraStatus && <p className="text-xs text-muted">{cameraStatus}</p>}
            {cameraError && <Notice ok={false}>{cameraError}</Notice>}
            <p className="text-xs text-muted">Arahkan QR code anggota ke kamera. Data dan foto anggota tampil setelah terbaca.</p>
          </div>

          <div className="border-t border-border pt-6" />

          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(code);
            }}
          >
            <Field label="Scan QR code / kode anggota">
              <input
                autoFocus
                className={inputCls}
                placeholder="Contoh: GPA-0001"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </Field>
            <Button type="submit" className="w-full">
              Cari anggota
            </Button>
            <p className="text-xs text-muted">
              Pemindai barcode USB bekerja sebagai keyboard: arahkan ke kolom ini lalu pindai.
            </p>
          </form>

          <div className="border-t border-border pt-6">
            <p className="micro mb-3">Pencarian manual</p>
            <div className="flex gap-2">
              <Select
                value={manualId}
                onChange={(v) => setManualId(v)}
                searchable
                options={[
                  { value: '', label: 'Pilih anggota' },
                  ...data.members.filter(isMemberActive).map((m) => ({ value: String(m.id), label: `${m.fullName} (${m.memberCode})` })),
                ]}
              />
              <Button
                variant="secondary"
                className="px-4"
                onClick={() => {
                  const m = memberOf(manualId);
                  run(m ? m.memberCode : '', m?.id);
                }}
              >
                Cari
              </Button>
            </div>
          </div>

          {result && <Notice ok={result.ok}>{result.msg}</Notice>}
        </Card>

        <div className="space-y-4 lg:col-span-3">
        {found && <Verification found={found} onConfirm={confirm} onReject={reject} onCancel={() => setFound(null)} />}
        <Card className="overflow-hidden p-0">
          <div className="px-6 pt-6">
            <p className="micro">Check-in hari ini · {fmtDate(t)}</p>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className={TH}>Anggota</th>
                  <th className={`${TH} hidden sm:table-cell`}>Kode</th>
                  <th className={TH}>Waktu</th>
                  <th className={TH}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {todays.length === 0 && (
                  <tr>
                    <td className={`${TD} text-muted`} colSpan={4}>
                      Belum ada check-in hari ini.
                    </td>
                  </tr>
                )}
                {todays.map((a) => {
                  const m = memberOf(a.memberId);
                  return (
                    <tr key={a.id} className="border-t border-border">
                      <td className={TD}>
                        <div className="flex items-center gap-3">
                          <Avatar name={m?.fullName ?? '?'} photo={m?.photoUrl} />
                          {m?.fullName ?? '-'}
                        </div>
                      </td>
                      <td className={`${TD} hidden text-muted sm:table-cell`}>{m?.memberCode ?? '-'}</td>
                      <td className={TD}>{a.time.slice(0, 5)}</td>
                      <td className={TD}>
                        <button
                          type="button"
                          className="text-xs font-semibold uppercase tracking-wider text-danger hover:underline"
                          onClick={() => {
                            if (window.confirm(`Hapus check-in ${m?.fullName ?? 'anggota'} pukul ${a.time.slice(0, 5)}?`)) {
                              deleteAttendance(a.id);
                            }
                          }}
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
        </div>
      </div>
    </>
  );
}

function Verification({ found, onConfirm, onReject, onCancel }) {
  const { member, status, membership, pkg, lastCheckin, blocked } = found;
  const daysLeft = membership && status === 'active' ? daysBetween(today(), membership.endDate) : null;

  return (
    <Card className="space-y-5">
      <p className="micro">Cocokkan wajah dengan foto</p>
      <div className="flex flex-col gap-5 sm:flex-row">
        {member.photoUrl ? (
          <img
            src={member.photoUrl}
            alt={`Foto ${member.fullName}`}
            className="h-64 w-full rounded-xl border border-border object-cover sm:w-52"
          />
        ) : (
          <div className="flex h-64 w-full flex-col items-center justify-center gap-3 rounded-xl border border-border bg-panel p-4 text-center sm:w-52">
            <Avatar name={member.fullName} size="h-20 w-20" />
            <p className="text-xs text-muted">Belum ada foto profil. Cocokkan dengan kartu identitas.</p>
          </div>
        )}

        <div className="flex-1 space-y-4">
          <div>
            <p className="font-display text-3xl uppercase leading-none text-text sm:text-4xl">{member.fullName}</p>
            <p className="mt-2 text-sm text-muted">
              {member.memberCode} · {member.phone}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="micro">Status</p>
              <div className="mt-2">
                <Badge status={status} />
              </div>
            </div>
            <div>
              <p className="micro">Paket</p>
              <p className="mt-2 text-sm text-text">{pkg?.name ?? '-'}</p>
            </div>
            <div>
              <p className="micro">Berlaku sampai</p>
              <p className="mt-2 text-sm text-text">{membership ? fmtDate(membership.endDate) : '-'}</p>
              {daysLeft !== null && <p className="text-xs text-lime">{daysLeft} hari lagi</p>}
            </div>
            <div>
              <p className="micro">Check-in terakhir</p>
              <p className="mt-2 text-sm text-text">
                {lastCheckin ? `${fmtDate(lastCheckin.date)}, ${lastCheckin.time.slice(0, 5)}` : 'Belum pernah'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {blocked ? (
        <>
          <Notice ok={false}>{blocked}</Notice>
          <div className="flex justify-end">
            <Button variant="secondary" onClick={onCancel}>
              Scan lagi
            </Button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={onReject}>
            Wajah tidak cocok
          </Button>
          <Button onClick={onConfirm}>Wajah cocok, check-in</Button>
        </div>
      )}
    </Card>
  );
}
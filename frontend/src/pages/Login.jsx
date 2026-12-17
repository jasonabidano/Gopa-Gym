import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { homeFor, useStore } from '../lib/store';
import { Brand } from '../components/Layout';
import { Button, Card, Field, Notice, inputCls } from '../components/ui';
import { config, demoAccounts } from '../lib/config';
import { isApiConfigured } from '../lib/api';
import ThemeToggle from '../components/ThemeToggle';

export default function Login() {
  const { session, login } = useStore();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (session) return <Navigate to={homeFor(session.role)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (!form.email.trim() || !form.password) {
      setError('Email dan password wajib diisi.');
      return;
    }
    setLoading(true);
    const res = await login(form.email.trim(), form.password);
    setLoading(false);
    if (!res.ok) setError(res.msg);
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between p-10 lg:flex lg:p-16">
        <div className="flex items-center justify-between">
          <Brand className="h-14" />
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex h-9 items-center gap-2 rounded-full border border-line bg-secondary px-4 text-xs font-semibold uppercase tracking-wider text-muted transition hover:border-lime/40 hover:text-lime"
            >
              <span aria-hidden="true">←</span> Kembali
            </Link>
            <ThemeToggle />
          </div>
        </div>
        <div className="mt-16 lg:mt-0">
          <h1 className="font-display text-7xl uppercase leading-[0.95] text-text">
            Speak fitness
            <br />
            with your <span className="text-lime">work</span>
          </h1>
        </div>
        <p className="micro mt-12">Gopa Gym 2026</p>
      </section>

      <section className="flex items-center justify-center p-6">
        <Card className="w-full max-w-md p-6 sm:p-8">
          <Link
            to="/"
            aria-label="Kembali ke beranda"
            className="mb-4 inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-secondary text-muted transition hover:border-lime/40 hover:text-lime lg:hidden"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </Link>
          <p className="micro">Masuk</p>
          <h2 className="mt-2 font-display text-4xl uppercase text-text">Selamat datang</h2>

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <Field label="Email">
              <input
                type="email"
                className={inputCls}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="nama@email.com"
              />
            </Field>
            <Field label="Password">
              <input
                type="password"
                className={inputCls}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="••••••••"
              />
            </Field>
            {error && <Notice ok={false}>{error}</Notice>}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Memproses…' : 'Login'}
            </Button>
          </form>

          {/* Akun demo cuma jalan di data lokal, backend gak kenal akun ini */}
          {config.showDemoAccounts && !isApiConfigured() && (
            <div className="mt-8 border-t border-border pt-5">
              <p className="micro mb-3">Akun demo</p>
              <ul className="space-y-2 text-xs text-muted">
                {demoAccounts.map(({ label, email, password }) => (
                  <li key={label}>
                    <span className="text-text">{label}:</span> {email} / {password}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </section>
    </div>
  );
}

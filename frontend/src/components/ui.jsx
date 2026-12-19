import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export const inputCls =
  'w-full h-11 rounded-xl bg-secondary border border-border px-4 text-sm text-text placeholder:text-muted focus:outline-none focus:border-lime';

export function Select({ value, onChange, options, className = 'w-full', searchable = false }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [query, setQuery] = useState('');
  const ref = useRef(null);
  const inputRef = useRef(null);
  const selectedIdx = options.findIndex((o) => String(o.value) === String(value));
  const selected = options[selectedIdx];
  const isPlaceholder = !selected || selected.value === '';

  const q = query.trim().toLowerCase();
  const visible =
    searchable && q
      ? options.filter((o) => o.value !== '' && String(o.label).toLowerCase().includes(q))
      : options;

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) close();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  useEffect(() => {
    if (open && searchable) inputRef.current?.focus();
  }, [open, searchable]);

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  const pick = (v) => {
    onChange(v);
    close();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      close();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setActive(selectedIdx >= 0 ? selectedIdx : 0);
        setOpen(true);
        return;
      }
      const d = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + d + visible.length) % visible.length);
    }
    if ((e.key === 'Enter' || e.key === ' ') && open && !searchable) {
      e.preventDefault();
      if (visible[active]) pick(visible[active].value);
    }
  };

  const onSearchKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!visible.length) return;
      const d = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + d + visible.length) % visible.length);
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (visible[active]) pick(visible[active].value);
    }
  };

  return (
    <div
      ref={ref}
      className={`relative ${className}`}
      onClick={(e) => e.preventDefault()}
    >
      <button
        type="button"
        onClick={() => {
          if (open) return close();
          setQuery('');
          setActive(selectedIdx >= 0 ? selectedIdx : 0);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex h-11 w-full items-center justify-between gap-3 rounded-xl border bg-secondary px-4 text-left text-sm transition focus:outline-none ${
          open ? 'border-lime ring-2 ring-lime/20' : 'border-border hover:border-lime/40'
        } ${isPlaceholder ? 'text-muted' : 'text-text'}`}
      >
        <span className="truncate">{selected ? selected.label : ''}</span>
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className={`h-4 w-4 shrink-0 text-lime transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        >
          <path d="M5 7.5l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 top-full z-30 mt-2 min-w-full w-max max-w-xs rounded-xl border border-border bg-card p-1.5 shadow-2xl shadow-black/40">
          {searchable && (
            <input
              ref={inputRef}
              type="text"
              value={query}
              placeholder="Ketik nama atau kode..."
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onSearchKeyDown}
              className="mb-1.5 h-9 w-full rounded-lg border border-border bg-secondary px-3 text-sm text-text placeholder:text-muted focus:border-lime focus:outline-none"
            />
          )}
          <ul role="listbox" className="max-h-64 overflow-y-auto">
            {visible.length === 0 && <li className="px-3 py-2.5 text-sm text-muted">Tidak ada yang cocok.</li>}
            {visible.map((o, i) => {
              const isSel = String(o.value) === String(value);
              const isActive = i === active;
              return (
                <li
                  key={String(o.value)}
                  role="option"
                  aria-selected={isSel}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(o.value)}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                    isSel ? 'bg-lime/10 font-semibold text-lime' : isActive ? 'bg-dim/5 text-text' : 'text-text'
                  } ${o.value === '' ? 'text-muted' : ''}`}
                >
                  <span className="truncate">{o.label}</span>
                  {isSel && (
                    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 shrink-0">
                      <path d="M4.5 10.5l3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

export const TH = 'px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.18em] text-muted';
export const TD = 'px-4 py-3 text-sm text-text';

export function Button({ variant = 'primary', size = 'md', className = '', ...props }) {
  const base =
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-condensed font-bold uppercase tracking-[0.09em] transition disabled:opacity-40 disabled:cursor-not-allowed';
  const sizes = {
    md: 'h-11 px-5 text-[15px]',
    sm: 'h-9 px-4 text-xs',
  };
  const variants = {
    primary: 'bg-lime text-ink hover:bg-limeBright',
    secondary: 'bg-secondary text-text border border-border hover:border-lime/40',
    danger: 'bg-danger text-text hover:brightness-110',
    ghost: 'text-[15px] text-muted hover:text-lime px-0 h-auto',
  };
  const sizeCls = variant === 'ghost' ? '' : sizes[size];
  return <button className={`${base} ${sizeCls} ${variants[variant]} ${className}`} {...props} />;
}

const ToastContext = createContext(null);
const MIN_SAVING_MS = 600;

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);

  const show = useCallback((next, hideAfter) => {
    clearTimeout(timer.current);
    setToast(next);
    if (hideAfter) timer.current = setTimeout(() => setToast(null), hideAfter);
  }, []);

  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setToast(null);
  }, []);

  const value = useMemo(() => ({ show, hide }), [show, hide]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && (
        <div
          key={toast.state}
          role="status"
          aria-live="polite"
          className="anim-save-pop pointer-events-none fixed right-4 top-4 z-[60] flex min-w-[240px] items-center gap-4 rounded-2xl border-2 border-lime bg-card px-6 py-4 shadow-2xl shadow-black/40 sm:right-6 sm:top-6"
        >
          {toast.state === 'saving' ? (
            <span className="h-6 w-6 shrink-0 animate-spin rounded-full border-[3px] border-lime border-r-transparent" />
          ) : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-lime text-ink">
              <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" aria-hidden="true">
                <path
                  d="M3 8.5l3.2 3L13 4.5"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="anim-save-draw"
                />
              </svg>
            </span>
          )}
          <p className="font-condensed text-lg font-bold uppercase tracking-[0.06em] text-text">{toast.text}</p>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useSaveState() {
  const toast = useContext(ToastContext);
  const [state, setState] = useState('idle');
  const timer = useRef(null);
  const startedAt = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const begin = () => {
    clearTimeout(timer.current);
    startedAt.current = Date.now();
    setState('saving');
    toast?.show({ state: 'saving', text: 'Menyimpan…' });
  };

  const abort = () => {
    clearTimeout(timer.current);
    setState('idle');
    toast?.hide();
  };

  const succeed = (then) => {
    const wait = Math.max(0, MIN_SAVING_MS - (Date.now() - startedAt.current));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setState('saved');
      toast?.show({ state: 'saved', text: 'Tersimpan' }, 1600);
      timer.current = setTimeout(() => {
        setState('idle');
        then?.();
      }, 900);
    }, wait);
  };

  return { state, begin, abort, succeed };
}

export function SaveButton({ state = 'idle', label = 'Simpan', className = '' }) {
  const saving = state === 'saving';
  const saved = state === 'saved';
  return (
    <Button type="submit" disabled={saving} className={className}>
      {saving && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" />}
      {saved && (
        <svg viewBox="0 0 16 16" className="anim-save-pop h-4 w-4 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M3 8.5l3.2 3L13 4.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="anim-save-draw"
          />
        </svg>
      )}
      <span className={saved ? 'anim-save-pop' : ''}>{saving ? 'Menyimpan' : saved ? 'Tersimpan' : label}</span>
    </Button>
  );
}

export function Card({ className = '', children }) {
  return <div className={`rounded-2xl bg-card border border-border p-6 ${className}`}>{children}</div>;
}

export function Field({ label, error, children }) {
  return (
    <label className="block space-y-1.5">
      <span className="micro block">{label}</span>
      {children}
      {error && <span className="block text-xs text-danger">{error}</span>}
    </label>
  );
}

export function Badge({ status }) {
  const map = {
    active: ['Aktif', 'bg-lime/10 text-lime'],
    expired: ['Kedaluwarsa', 'bg-dim/5 text-muted'],
    none: ['Belum ada', 'bg-dim/5 text-muted'],
    inactive: ['Nonaktif', 'bg-danger/10 text-danger'],
    pending: ['Pending', 'bg-pending/10 text-pending'],
  };
  const [label, cls] = map[status] || map.none;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${cls}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

// Tab horizontal: panah kiri/kanan untuk pindah, Home/End ke ujung
export function Tabs({ tabs, value, onChange, label = 'Bagian halaman', className = '' }) {
  const ref = useRef(null);

  const onKeyDown = (e) => {
    const idx = tabs.findIndex((tab) => tab.key === value);
    if (idx < 0) return;

    let next = null;
    if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next === null) return;

    e.preventDefault();
    onChange(tabs[next].key);
    ref.current?.querySelectorAll('[role="tab"]')[next]?.focus();
  };

  return (
    <div
      ref={ref}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={`flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${className}`}
    >
      {tabs.map((tab) => {
        const selected = tab.key === value;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            id={`tab-${tab.key}`}
            aria-selected={selected}
            aria-controls={`panel-${tab.key}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.key)}
            className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-3 font-condensed text-xs font-bold uppercase tracking-[0.09em] transition sm:px-4 sm:text-sm ${
              selected ? 'border-lime text-lime' : 'border-transparent text-muted hover:text-text'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

// Isi tab yang tidak aktif tidak dirender, jadi halaman tidak menumpuk
export function TabPanel({ id, active, className = '', children }) {
  if (!active) return null;
  return (
    <div role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} className={className}>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-5xl uppercase leading-none text-text">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Stat({ label, value, hint }) {
  return (
    <Card>
      <p className="micro">{label}</p>
      <p className="mt-3 break-words font-display text-4xl leading-none text-text">{value}</p>
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
    </Card>
  );
}

export function Avatar({ name, photo, size = 'h-9 w-9' }) {
  if (photo) return <img src={photo} alt={name} className={`${size} rounded-full object-cover`} />;
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  return (
    <span className={`${size} inline-flex shrink-0 items-center justify-center rounded-full bg-lime text-xs font-bold text-ink`}>
      {initials}
    </span>
  );
}

export function Modal({ open, title, onClose, children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-display text-3xl uppercase text-text">{title}</h2>
          <button onClick={onClose} className="text-2xl leading-none text-muted hover:text-lime" aria-label="Tutup">
            &times;
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Notice({ ok, children }) {
  return (
    <div
      className={`rounded-xl border px-4 py-3 text-sm ${
        ok ? 'border-lime/40 bg-lime/10 text-lime' : 'border-danger/40 bg-danger/10 text-danger'
      }`}
    >
      {children}
    </div>
  );
}
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../lib/store';
import { isMemberActive } from '../lib/utils';
import Chatbot from './Chatbot';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';
import { Button } from './ui';
import {
  IconAnalytics,
  IconAttendance,
  IconBell,
  IconDashboard,
  IconLogout,
  IconMembers,
  IconPackages,
  IconProducts,
  IconQr,
  IconSearch,
  IconSettings,
  IconTransactions,
} from './icons';

const ADMIN_NAV = [
  { key: 'dashboard', label: 'Dashboard', to: '/admin', icon: IconDashboard, section: 'Overview' },
  { key: 'checkin', label: 'QR Check-in', to: '/admin/checkin', icon: IconQr, section: 'Operations', live: true },
  { key: 'members', label: 'Members', to: '/admin/members', icon: IconMembers, count: true },
  { key: 'transactions', label: 'Transactions', to: '/admin/transactions', icon: IconTransactions },
  { key: 'attendance', label: 'Attendance', to: '/admin/attendance', icon: IconAttendance },
  { key: 'packages', label: 'Packages', to: '/admin/packages', icon: IconPackages, section: 'Setup' },
  { key: 'products', label: 'Products', to: '/admin/products', icon: IconProducts },
  { key: 'analytics', label: 'Analytics', to: '/admin/analytics', icon: IconAnalytics, section: 'Insights' },
];

const ADMIN_TITLES = {
  '/admin': 'Dashboard',
  '/admin/members': 'Members',
  '/admin/packages': 'Packages',
  '/admin/products': 'Products',
  '/admin/checkin': 'QR Check-in',
  '/admin/attendance': 'Attendance',
  '/admin/transactions': 'Transactions',
  '/admin/analytics': 'Analytics',
};

export function Brand({ className = 'h-12' }) {
  return <Logo variant="full" className={className} />;
}

function useClockLine() {
  const [line, setLine] = useState('');
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const day = now.toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      setLine(`${day}  ·  ${time} WIB`);
    };
    tick();
    const id = setInterval(tick, 30000);
    return () => clearInterval(id);
  }, []);
  return line;
}

function initialsOf(name = '') {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || 'M'
  );
}

function Initials({ name = '', className = '' }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full bg-chip font-semibold text-text ${className}`}
    >
      {initialsOf(name)}
    </span>
  );
}

function SidebarLink({ item, count }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.to === '/admin'}
      className={({ isActive }) =>
        `relative flex h-10 items-center gap-[11px] rounded-lg pl-[13px] pr-3 text-[11.5px] font-medium transition ${
          isActive ? 'bg-lime/[0.078] text-lime' : 'text-muted hover:text-text'
        }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 bg-lime" />}
          <Icon className={isActive ? 'text-lime' : 'text-muted'} />
          <span className="truncate">{item.label}</span>
          {item.count && <span className="ml-auto text-[8px] font-medium text-faint">{count}</span>}
          {item.live && (
            <span className="ml-auto text-[7px] font-semibold uppercase tracking-[1px] text-lime">Live</span>
          )}
        </>
      )}
    </NavLink>
  );
}

export function AdminLayout() {
  const { data, session, can, logout } = useStore();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const clock = useClockLine();

  const items = ADMIN_NAV.filter((item) => can(item.key));
  const groups = [];
  for (const item of items) {
    if (item.section || groups.length === 0) {
      groups.push({ name: item.section || 'Overview', items: [] });
    }
    groups[groups.length - 1].items.push(item);
  }

  const title = ADMIN_TITLES[pathname];
  const memberCount = data.members.filter(isMemberActive).length.toLocaleString('en-US');
  const roleLabel = 'Administrator';
  const [menuOpen, setMenuOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <div className="flex min-h-screen bg-base">
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-screen w-[260px] shrink-0 flex-col border-r border-hairline bg-panel transition-transform lg:sticky lg:top-0 lg:translate-x-0 ${
          navOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-6 pt-6">
          <Link
            to="/"
            aria-label="Kembali ke halaman landing"
            title="Kembali ke halaman landing"
            className="inline-flex transition hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-lime rounded"
          >
            <Brand className="h-11" />
          </Link>
        </div>

        <nav onClick={() => setNavOpen(false)} className="mt-10 flex-1 overflow-y-auto px-4">
          {groups.map((group, index) => (
            <div key={group.name} className={index === 0 ? '' : 'mt-4'}>
              <p className="px-2 text-[8px] font-semibold uppercase leading-none tracking-[1.4px] text-faint">
                {group.name}
              </p>
              <div className="mt-2 space-y-1">
                {group.items.map((item) => (
                  <SidebarLink key={item.key} item={item} count={memberCount} />
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="px-4 pb-6">
          <div className="h-px w-full bg-hairline" />
          <div className="mt-[22px] flex items-center gap-3 px-1">
            <Initials name={session.name} className="h-8 w-8 text-[11px]" />
            <div className="min-w-0">
              <p className="truncate text-[11px] font-medium leading-[13px] text-text">{session.name}</p>
              <p className="mt-[3px] truncate text-[8.5px] leading-[10px] text-faint">{roleLabel}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              aria-label="Logout"
              title="Logout"
              className="ml-auto text-faint transition hover:text-text"
            >
              <IconLogout />
            </button>
          </div>
        </div>
      </aside>

      {navOpen && (
        <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setNavOpen(false)} aria-hidden="true" />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[72px] shrink-0 items-center gap-4 border-b border-hairline px-4 sm:px-8">
          <button
            type="button"
            onClick={() => setNavOpen(true)}
            aria-label="Buka menu"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-secondary text-muted transition hover:text-text lg:hidden"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="min-w-0">
            <h1 className="truncate font-condensed text-[24px] font-bold leading-[29px] text-text">{title}</h1>
            <p className="truncate text-[9.5px] leading-[11px] text-faint">{clock}</p>
          </div>

          <div className="ml-auto flex items-center gap-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                navigate('/admin/members');
              }}
              className="hidden h-[34px] w-[220px] items-center gap-2 rounded-full border border-line bg-secondary pl-[15px] lg:flex"
            >
              <IconSearch className="text-faint" />
              <input
                className="h-full w-full bg-transparent pr-3 text-[9px] text-text placeholder:text-faint focus:outline-none"
                placeholder="Search members, transactions…"
                aria-label="Search"
              />
            </form>
            <button
              type="button"
              aria-label="Notifications"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-secondary text-muted transition hover:text-text"
            >
              <IconBell />
            </button>
            <ThemeToggle className="!h-9 !w-9 !border-line" />
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-label="User menu"
                aria-expanded={menuOpen}
                className="block rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-lime"
              >
                <Initials name={session.name} className="h-8 w-8 text-[10px]" />
                <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-lime ring-2 ring-base" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-[44px] z-50 w-[224px] rounded-xl border border-line bg-secondary p-3 shadow-xl shadow-black/40">
                  <div className="flex items-center gap-3">
                    <Initials name={session.name} className="h-9 w-9 text-[11px]" />
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium leading-[14px] text-text">{session.name}</p>
                      <p className="mt-[2px] truncate text-[9px] leading-[11px] text-faint">{roleLabel}</p>
                    </div>
                  </div>
                  <div className="mt-3 border-t border-hairline pt-3">
                    <p className="truncate text-[9px] leading-[11px] text-faint">{session.email}</p>
                    <p className="mt-1 text-[9px] leading-[11px] text-faint">
                      Role: <span className="text-muted">{roleLabel}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      logout();
                      navigate('/login');
                    }}
                    className="mt-3 flex w-full items-center gap-2 rounded-lg border border-line px-3 py-2 text-[10px] font-medium text-text transition hover:border-lime/40 hover:text-lime"
                  >
                    <IconLogout />
                    Log out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function MemberLayout() {
  const { session, logout } = useStore();
  const navigate = useNavigate();
  const displayName = session?.name || 'Member';

  const navCls = ({ isActive }) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      isActive ? 'bg-lime/10 text-lime' : 'text-muted hover:text-text'
    }`;

  const doLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-base">
      <header className="sticky top-0 z-30 border-b border-border bg-base/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <Link
            to="/"
            aria-label="Kembali ke halaman landing"
            className="rounded transition hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-lime"
          >
            <Brand className="h-9" />
          </Link>

          <nav
            className="order-last flex basis-full items-center gap-1 border-t border-border pt-2 md:order-none md:basis-auto md:border-0 md:pt-0"
            aria-label="Navigasi member"
          >
            <NavLink to="/member" end className={navCls}>
              Dashboard
            </NavLink>
            <NavLink to="/member/barcode" className={navCls}>
              QR Code
            </NavLink>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden text-sm text-muted md:inline">{displayName}</span>
            <ThemeToggle className="!h-9 !w-9" />
            <Button variant="secondary" size="sm" onClick={doLogout}>
              Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>

      <Chatbot />
    </div>
  );
}
import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useStore } from '../lib/store';
import { config, waLink } from '../lib/config';
import { fmtRp, isPackageActive } from '../lib/utils';
import Chatbot from '../components/Chatbot';
import ThemeToggle from '../components/ThemeToggle';
import { Brand } from '../components/Layout';

gsap.registerPlugin(ScrollTrigger);

const FACILITY_IMAGES = [
  '/images/facility-rack.webp',
  '/images/facility-legpress.webp',
  '/images/facility-cable-smith.webp',
  '/images/facility-lat-pulldown.webp',
];

function FacilitySlider({ labels, images }) {
  const trackRef = useRef(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  const update = () => {
    const el = trackRef.current;
    if (!el) return;
    setEdge({
      start: el.scrollLeft <= 4,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4,
    });
  };

  const slide = (dir) => {
    const el = trackRef.current;
    if (!el) return;
    const card = el.firstElementChild;
    const step = card ? card.getBoundingClientRect().width + 16 : el.clientWidth;
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  const arrowCls =
    'inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card text-text transition hover:border-lime hover:text-lime disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-border disabled:hover:text-text';

  return (
    <div className="mt-10">
      <div className="mb-4 flex justify-end gap-3">
        <button type="button" aria-label="Sebelumnya" onClick={() => slide(-1)} disabled={edge.start} className={arrowCls}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <button type="button" aria-label="Berikutnya" onClick={() => slide(1)} disabled={edge.end} className={arrowCls}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
        </button>
      </div>
      <div
        ref={trackRef}
        onScroll={update}
        className="flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {labels.map((label, i) => (
          <div
            key={label}
            className="group relative w-[82%] shrink-0 snap-start overflow-hidden rounded-2xl sm:w-[calc(50%-8px)] lg:w-[calc(33.333%-11px)]"
          >
            <img src={images[i]} alt={label} draggable="false" className="h-80 w-full object-cover transition duration-500 group-hover:scale-110" />
            <span className="absolute bottom-3 left-3 rounded-full bg-base/90 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider">
              {label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

const t = {
  nav: [
    ['Beranda', '#top'],
    ['Tentang kami', '#commitment'],
    ['Membership', '#membership'],
    ['Fasilitas', '#facilities'],
    ['Lokasi', '#location'],
    ['Kontak', '#footer'],
  ],
  login: 'Masuk',
  getStarted: 'Mulai',
  heroEyebrow: 'Gopa Gym — Klub Fitness Premium',
  heroWords: ['Mulai', 'Fitness', 'Bersama', 'Kami'],
  heroAlt: 'Atlet di Gopa Gym',
  joinNow: 'Daftar sekarang',
  learnMore: 'Pelajari lebih lanjut',
  heroDesc: 'Alat dan ruang latihan untuk membangun kebiasaan sehat Anda setiap hari.',
  heroNote: 'Tanpa biaya pendaftaran · Batalkan kapan saja',
  heroStats: [
    ['42', '', 'Stasiun alat'],
    ['2', '', 'Zona latihan'],
  ],
  activeMembers: 'Anggota tercatat',
  marquee: ['Tips fitness', 'Aksesoris latihan', 'Panduan nutrisi', 'Program kekuatan'],
  commitmentEyebrow: 'Komitmen kami · 02',
  commitmentTitle: 'Komitmen kami untuk kebugaran Anda',
  commitmentDesc:
    'Bergabunglah dengan komunitas gym kami dan mulai perjalanan menuju kebugaran, kesehatan, dan kesejahteraan. Dengan alat yang terawat dan suasana yang bersahabat.',
  pillars: [
    ['Pengalaman Gopa Gym di Karangasem', 'Satu membership, satu standar. Peralatan yang benar-benar dirawat.'],
    ['Didedikasikan untuk keberhasilan fitness Anda', 'Rencana yang jelas, pemantauan progres yang jujur, dan tim lantai yang mengenal Anda.'],
  ],
  pillarBrand: 'Peralatan gym terbaik di Karangasem',
  pillarMeta: '42 stasiun · beban bebas · kardio',
  zoneCardio: 'Alat kardio',
  zoneStrength: 'Strength Training',
  numbersEyebrow: 'Dalam angka · 03',
  numbers: [
    ['Stasiun alat', 'Beban bebas & kardio'],
    ['Zona latihan', 'Strength training & kardio'],
    ['Anggota tercatat', 'Warga Karangasem dan sekitarnya'],
  ],
  membershipEyebrow: 'Membership · 04',
  membershipTitle: 'Nikmati manfaat eksklusif',
  membershipDesc: 'Tiga pilihan paket yang jelas. Setiap membership sudah termasuk asesmen fitness dan bimbingan di lantai.',
  membershipName: (name) => `Membership ${name}`,
  perDays: (days) => `/ ${days} hari`,
  tiers: [
    ['Akses penuh alat latihan', 'Fasilitas loker', 'Bayar per kunjungan'],
    ['Akses penuh alat latihan', 'Fasilitas loker', 'Bar minuman & suplemen'],
  ],
  facilitiesEyebrow: 'Fasilitas · 05',
  facilitiesTitle: 'Peralatan modern untuk setiap latihan',
  facilitiesDesc:
    'Dua zona, satu alur. Strength training dan kardio sudah direncanakan agar Anda tidak perlu menunggu alat. Semua alat tersedia di kedua cabang.',
  facilities: ['Power rack', 'Leg press', 'Cable & Smith machine', 'Lat pulldown'],
  ctaEyebrow: 'Siap kapan pun Anda siap',
  ctaTitle: 'Gabung komunitas fitness kami',
  ctaDesc: 'Mulai dengan asesmen gratis, temui pelatih, dan berlatih dengan program yang disesuaikan dengan jadwal Anda.',
  ctaStats: [
    ['420', '+', 'Anggota tercatat'],
    ['42', '', 'Stasiun alat'],
    ['2', '', 'Zona latihan'],
  ],
  locationEyebrow: 'Lokasi',
  locationTitle: 'Temukan kami di Manggis',
  mapTitle: 'Lokasi Gopa Gym',
  openMaps: 'Buka di Google Maps →',
  copyright: '© 2026 Gopa Gym. Hak cipta dilindungi.',
};

function Eyebrow({ children }) {
  return <p data-reveal className="micro !text-lime">{children}</p>;
}

const BRANCHES = [
  {
    label: 'Cabang 1',
    name: 'Gopa Gym Buitan',
    address: config.gym.address,
    query: `${config.gym.lat},${config.gym.lng}`,
  },
  {
    label: 'Cabang 2',
    name: 'Gopa Gym Antiga',
    address: 'FFGV+7RJ, Jalan Raya Tengading Amlapura, Antiga Kelod, Manggis, Karangasem Regency, Bali 80871',
    query: '-8.524287,115.494516',
    mapsUrl: 'https://maps.app.goo.gl/vkt3VEYdm64adho98',
  },
];

export default function Landing() {
  const { data } = useStore();
  const packages = data.packages.filter(isPackageActive).slice(0, 3);
  const rootRef = useRef(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const q = (sel) => root.querySelectorAll(sel);

      gsap
        .timeline({ defaults: { ease: 'power3.out' } })
        .from(q('[data-hero-eyebrow]'), { y: 16, opacity: 0, duration: 0.6 })
        .from(q('[data-hero-word]'), { yPercent: 110, duration: 1, stagger: 0.12 }, '-=0.3')
        .from(q('[data-hero-fade]'), { y: 20, opacity: 0, duration: 0.7, stagger: 0.1 }, '-=0.6')
        .from(q('[data-hero-img]'), { clipPath: 'inset(0 0 100% 0)', duration: 1.2, ease: 'power4.inOut' }, '-=1');

      gsap.to(q('[data-parallax]'), {
        yPercent: -8,
        ease: 'none',
        scrollTrigger: { trigger: q('[data-hero-img]')[0], start: 'top bottom', end: 'bottom top', scrub: true },
      });

      gsap.to(q('[data-marquee]'), { xPercent: -50, duration: 25, ease: 'none', repeat: -1 });

      q('[data-reveal]').forEach((el) => {
        gsap.from(el, {
          y: 40,
          opacity: 0,
          duration: 0.9,
          ease: 'power3.out',
          scrollTrigger: { trigger: el, start: 'top 85%', once: true },
        });
      });

      q('[data-reveal-group]').forEach((group) => {
        const items = gsap.utils.toArray(group.children);
        gsap.fromTo(
          items,
          { y: 50, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.8,
            stagger: 0.12,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: { trigger: group, start: 'top 92%', once: true },
          },
        );
      });

      q('[data-count]').forEach((el) => {
        const end = Number(el.dataset.count);
        const suffix = el.dataset.suffix || '';
        const counter = { v: 0 };
        gsap.to(counter, {
          v: end,
          duration: 1.8,
          ease: 'power2.out',
          scrollTrigger: { trigger: el, start: 'top 90%', once: true },
          onUpdate: () => {
            el.textContent = `${Math.round(counter.v)}${suffix}`;
          },
        });
      });
    });

    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener('load', refresh);
    document.fonts?.ready.then(refresh);
    const timer = setTimeout(refresh, 800);

    return () => {
      window.removeEventListener('load', refresh);
      clearTimeout(timer);
      mm.revert();
    };
  }, []);

  return (
    <div ref={rootRef} id="top" className="min-h-screen overflow-x-hidden bg-base text-text">
      <header className="sticky top-0 z-30 border-b border-border bg-base/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 py-4">
          <Brand className="h-12" />
          <nav className="hidden items-center gap-7 lg:flex">
            {t.nav.map(([label, href]) => (
              <a key={href} href={href} className="font-sans text-[11px] font-semibold uppercase tracking-[1.2px] text-text transition hover:!text-lime">
                {label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link to="/login" className="inline-flex h-10 items-center rounded-full bg-lime px-6 font-condensed text-[13px] font-bold uppercase tracking-[1.2px] text-ink transition hover:-translate-y-0.5 hover:bg-limeBright">
              {t.login}
            </Link>
          </div>
        </div>
      </header>

      <section className="mx-auto grid min-h-[calc(100vh-81px)] max-w-7xl items-center gap-12 px-6 py-16 lg:grid-cols-[1.1fr_1fr] lg:items-start lg:gap-10 lg:pb-20 lg:pt-10">
        <div>
          <p data-hero-eyebrow className="micro flex items-center gap-3 !text-lime">
            <span className="h-px w-10 bg-lime" />
            {t.heroEyebrow}
          </p>
          <h1 className="mt-6 font-display text-[64px] uppercase leading-[0.86] md:text-[88px] xl:text-[112px]">
            {t.heroWords.map((word, i) => (
              <span key={word} className="block overflow-hidden">
                <span data-hero-word className="inline-block">
                  {i === 1 ? <span className="text-outline">{word}</span> : word}
                </span>
              </span>
            ))}
          </h1>
          <div data-hero-fade className="mt-8 flex flex-wrap gap-3">
            <a
              href={waLink('Halo Gopa Gym, saya mau daftar member. Bisa info paket dan lokasi gym?')}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-12 items-center rounded-full bg-lime px-7 font-condensed text-[15px] font-bold uppercase tracking-[0.09em] text-ink transition hover:-translate-y-0.5 hover:bg-limeBright"
            >
              {t.joinNow}
            </a>
            <a
              href="#commitment"
              className="inline-flex h-12 items-center rounded-full border border-border bg-secondary px-7 font-condensed text-[15px] font-bold uppercase tracking-[0.09em] text-text transition hover:-translate-y-0.5 hover:border-lime/40"
            >
              {t.learnMore}
            </a>
          </div>
          <p data-hero-fade className="mt-6 max-w-md text-base leading-relaxed text-muted">
            {t.heroDesc}
          </p>
          <p data-hero-fade className="mt-4 text-sm text-muted">
            {t.heroNote}
          </p>

          <div data-hero-fade className="mt-14 grid grid-cols-2 gap-6 border-t border-border pt-8">
            {t.heroStats.map(([value, suffix, label]) => (
              <div key={label}>
                <p className="font-display text-[56px] leading-none text-lime" data-count={/^\d+$/.test(value) ? value : undefined} data-suffix={suffix}>
                  {value}
                  {suffix}
                </p>
                <p className="micro mt-1 text-[10px]">{label}</p>
              </div>
            ))}
          </div>
        </div>

        <div data-hero-img className="relative">
          <div className="absolute -left-6 bottom-12 z-10 flex items-center gap-4 rounded-2xl border border-border bg-card/95 px-5 py-4 shadow-2xl backdrop-blur">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-lime font-display text-lg text-ink">
              ✓
            </span>
            <div>
              <p className="font-display text-3xl leading-none text-text">420+</p>
              <p className="micro mt-1 text-[10px]">{t.activeMembers}</p>
            </div>
          </div>
          <div className="absolute inset-0 translate-x-4 translate-y-4 rounded-3xl bg-lime" />
          <div className="relative overflow-hidden rounded-3xl">
            <img
              data-parallax
              src="/images/hero.webp"
              alt={t.heroAlt}
              className="aspect-[4/5] w-full scale-110 object-cover"
            />
          </div>
        </div>
      </section>

      <div className="overflow-hidden bg-lime py-4">
        <div data-marquee className="flex w-max whitespace-nowrap font-serif text-xl italic text-ink">
          {[...t.marquee, ...t.marquee, ...t.marquee, ...t.marquee].map((item, i) => (
            <span key={i} className="px-8">
              {item} ✦
            </span>
          ))}
        </div>
      </div>

      <section id="commitment" className="mx-auto max-w-7xl px-6 py-24">
        <Eyebrow>{t.commitmentEyebrow}</Eyebrow>
        <h2 data-reveal className="mt-4 font-display text-[44px] uppercase sm:text-section-xl">
          {t.commitmentTitle}
        </h2>
        <p data-reveal className="mt-6 max-w-2xl text-muted">
          {t.commitmentDesc}
        </p>

        <div data-reveal-group className="mt-12 grid gap-4 md:grid-cols-3">
          {t.pillars.map(([title, desc]) => (
            <div key={title} className="rounded-2xl border border-border bg-card p-8 transition duration-300 hover:-translate-y-1 hover:border-lime/40">
              <p className="font-condensed text-pillar-title font-bold uppercase">{title}</p>
              <p className="mt-4 text-sm text-muted">{desc}</p>
            </div>
          ))}
          <div className="flex flex-col justify-between rounded-2xl bg-lime p-8 text-ink transition duration-300 hover:-translate-y-1">
            <p className="font-condensed text-[28px] font-bold uppercase leading-[30px]">{t.pillarBrand}</p>
            <p className="mt-8 text-xs font-semibold uppercase tracking-wider">{t.pillarMeta}</p>
          </div>
        </div>

        <div data-reveal-group className="mt-4 grid gap-4 md:grid-cols-2">
          {[
            ['/images/cardio.webp', t.zoneCardio],
            ['/images/strength.webp', t.zoneStrength],
          ].map(([src, label]) => (
            <div key={src} className="group relative overflow-hidden rounded-2xl">
              <img src={src} alt={label} className="h-72 w-full object-cover transition duration-700 group-hover:scale-105 md:h-96" />
              <span className="absolute bottom-4 left-4 rounded-full bg-base/90 px-4 py-2 text-xs font-semibold uppercase tracking-wider">
                {label}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 pb-24">
        <Eyebrow>{t.numbersEyebrow}</Eyebrow>
        <div data-reveal-group className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            ['42', '', ...t.numbers[0], 'bg-lime text-ink'],
            ['2', '', ...t.numbers[1], 'bg-card text-text border border-border'],
            ['420', '+', ...t.numbers[2], 'bg-lime text-ink'],
          ].map(([value, suffix, label, sub, cls]) => (
            <div key={label} className={`rounded-2xl p-8 transition duration-300 hover:-translate-y-1 ${cls}`}>
              <p className="font-display text-stat-lg" data-count={value} data-suffix={suffix}>
                0{suffix}
              </p>
              <p className="mt-4 text-xs font-semibold uppercase tracking-wider">{label}</p>
              <p className="mt-1 text-xs opacity-70">{sub}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="membership" className="mx-auto max-w-7xl px-6 pb-24">
        <Eyebrow>{t.membershipEyebrow}</Eyebrow>
        <h2 data-reveal className="mt-4 font-display text-[40px] uppercase sm:text-section-lg">
          {t.membershipTitle}
        </h2>
        <p data-reveal className="mt-4 text-muted">
          {t.membershipDesc}
        </p>

        <div data-reveal-group className={`mt-12 grid gap-4 ${packages.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
          {packages.map((p, i) => {
            const featured = i === 1;
            return (
              <div
                key={p.id}
                className={`flex flex-col rounded-2xl border p-8 transition duration-300 hover:-translate-y-2 hover:shadow-2xl ${
                  featured ? 'border-lime bg-lime text-ink' : 'border-border bg-card hover:border-lime/40'
                }`}
              >
                <p className="font-condensed text-pkg-title font-bold uppercase">{t.membershipName(p.name)}</p>
                <p className={`mt-6 font-display text-price ${featured ? 'text-ink' : 'text-lime'}`}>{fmtRp(p.price)}</p>
                <p className={`mt-4 text-xs uppercase tracking-wider ${featured ? 'text-ink/70' : 'text-muted'}`}>
                  {t.perDays(p.durationDays)}
                </p>
                <ul className="mt-8 flex-1 space-y-3 text-sm">
                  {(t.tiers[i] || t.tiers[0]).map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <span className={featured ? 'text-ink' : 'text-lime'}>✓</span>
                      {f}
                    </li>
                  ))}
                </ul>
                <a
                  href={waLink(`Halo Gopa Gym, saya mau daftar member paket ${p.name} (${p.durationDays} hari, ${fmtRp(p.price)}).`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`mt-8 inline-flex h-12 items-center justify-center rounded-full font-condensed text-[15px] font-bold uppercase tracking-[0.09em] transition hover:-translate-y-0.5 ${
                    featured ? 'bg-ink text-[#A5E900]' : 'bg-lime text-ink hover:bg-limeBright'
                  }`}
                >
                  {t.joinNow} →
                </a>
              </div>
            );
          })}
        </div>
      </section>

      <section id="facilities" className="mx-auto max-w-7xl px-6 pb-24">
        <Eyebrow>{t.facilitiesEyebrow}</Eyebrow>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
          <h2 data-reveal className="font-display text-[40px] uppercase sm:text-section-lg">
            {t.facilitiesTitle}
          </h2>
          <p data-reveal className="max-w-sm text-muted">
            {t.facilitiesDesc}
          </p>
        </div>
        <FacilitySlider labels={t.facilities} images={FACILITY_IMAGES} />
      </section>

      <section className="relative overflow-hidden">
        <img src="/images/cta.webp" alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-base/70" />
        <div className="relative mx-auto max-w-7xl px-6 py-24">
          <div data-reveal className="max-w-xl rounded-2xl bg-lime p-10 text-ink">
            <p className="micro !text-ink/60">{t.ctaEyebrow}</p>
            <h2 className="mt-3 font-display text-[40px] uppercase leading-[42px] sm:text-cta-title">{t.ctaTitle}</h2>
            <p className="mt-4 text-sm">{t.ctaDesc}</p>
            <div data-reveal-group className="mt-8 grid grid-cols-3 gap-4 border-t border-ink/15 pt-6">
              {t.ctaStats.map(([value, suffix, label]) => (
                <div key={label}>
                  <p className="font-display text-stat-md">
                    {value}
                    {suffix}
                  </p>
                  <p className="text-[10px] font-semibold uppercase tracking-wider opacity-70">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="location" className="mx-auto max-w-7xl px-6 py-24">
        <Eyebrow>{t.locationEyebrow}</Eyebrow>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
          <h2 data-reveal className="font-display text-[40px] uppercase sm:text-section-lg">
            {t.locationTitle}
          </h2>
          <p data-reveal className="max-w-sm text-muted">
            {config.gym.address}
          </p>
        </div>
        <div className="mt-12 grid gap-8 md:grid-cols-2">
          {BRANCHES.map((branch) => {
            const q = encodeURIComponent(branch.query);
            return (
              <div key={branch.name} data-reveal>
                <p className="micro !text-lime">{branch.label}</p>
                <p className="mt-1 font-display text-2xl uppercase">{branch.name}</p>
                <p className="mt-2 text-sm text-muted">{branch.address}</p>
                <div className="mt-6 overflow-hidden rounded-2xl border border-border">
                  <iframe
                    title={`${t.mapTitle} – ${branch.name}`}
                    src={`https://www.google.com/maps?q=${q}&z=17&output=embed`}
                    className="h-80 w-full border-0"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                </div>
                <a
                  href={branch.mapsUrl ?? `https://www.google.com/maps/search/?api=1&query=${q}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-block text-sm font-semibold uppercase tracking-wider text-lime"
                >
                  {t.openMaps}
                </a>
              </div>
            );
          })}
        </div>
      </section>

      <footer id="footer" className="border-t border-border bg-base px-6 py-10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6">
          <Brand className="h-12" />
          <p className="text-sm text-muted">
            {config.gym.address} · {config.gym.email} · {config.gym.phone}
          </p>
          <p className="text-xs text-muted">{t.copyright}</p>
        </div>
      </footer>

      <Chatbot />
    </div>
  );
}

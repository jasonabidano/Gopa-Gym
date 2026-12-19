// Logo Gopa Gym dua lapis:
//  - lapis hijau: gambar biasa (warna tetap)
//  - lapis putih: dipakai sebagai mask, diwarnai currentColor
// Kelas "text-text" membuat bagian putih otomatis putih di tema gelap dan hitam di tema terang.
// Taruh keempat file PNG di frontend/public/images/.
const FILES = {
  full: { name: 'logo-full', ratio: '800 / 402' },
  mark: { name: 'logo-mark', ratio: '520 / 177' },
};

export default function Logo({ variant = 'full', className = 'h-10' }) {
  const base = import.meta.env.BASE_URL;
  const { name, ratio } = FILES[variant];
  const mask = `url(${base}images/${name}-mask.webp)`;

  return (
    <span
      role="img"
      aria-label="Gopa Gym"
      className={`relative inline-block shrink-0 text-text ${className}`}
      style={{ aspectRatio: ratio }}
    >
      <img
        src={`${base}images/${name}-green.webp`}
        alt=""
        draggable="false"
        className="absolute inset-0 h-full w-full"
      />
      <span
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          backgroundColor: 'currentColor',
          WebkitMaskImage: mask,
          maskImage: mask,
          WebkitMaskSize: '100% 100%',
          maskSize: '100% 100%',
          WebkitMaskRepeat: 'no-repeat',
          maskRepeat: 'no-repeat',
        }}
      />
    </span>
  );
}

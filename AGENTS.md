# AGENTS.md — Gopa Gym

Folder ini monorepo berisi **tiga paket terpisah** tanpa workspace npm:

| Paket | Tumpukan | Node/Python | Bacaan |
|---|---|---|---|
| `frontend/` | React 18 + Vite 5 + Tailwind 3 | Node 20 (CI) | root `README.md` |
| `backend/` | Express 5 + Prisma 7 + PostgreSQL (Supabase) | Node >= 22 | `backend/README.md`, `docs/api-contract.md` |
| `chatbot/` | Python (IndoBERT + Gemini) | conda env `ml-dl`, Python 3.11 | `chatbot/README.md` |

Perintah selalu dijalankan **di dalam folder paket**, tidak di root. Ada `package-lock.json` di root tanpa `package.json` — jangan sekali-kali `npm install` di root.

## Verifikasi cepat (enggak ada test suite)

```bash
cd frontend && npm run build && npm run check:secrets   # CI juga cuma ini
cd backend  && npx eslint .                             # CI backend cuma lint
```

Tidak ada script `test` di `frontend/package.json` maupun `backend/package.json`. CI (`.github/workflows/ci.yml`) hanya build frontend + secret scan + lint backend. Tidak ada step deploy. `.githooks/pre-commit` menjalankan `check:secrets`, tapi `core.hooksPath` belum dikonfigurasi — jalankan manual atau `git config core.hooksPath .githooks`.

`check:secrets` memindai **semua file ter-track** (frontend + backend + chatbot) mencari `password=...`, `api_key=...`, dll. Placeholder (`change-me`, `demo`, `process.env`) diabaikan. Gagal kalau ada file `.env` ter-track. Backend `node_modules`-nya belum ter-install di mesin ini, jadi `npx eslint` di backend gagal dengan `Cannot find module 'neostandard'` sampai `npm install` dijalankan.

## Frontend

- Data defaultnya dari **localStorage** (`src/lib/localData.js`). Kalau `VITE_API_URL` kosong, frontend berjalan tanpa backend. Saat ini hanya endpoint `/packages` yang benar-benar manggil backend — anggota, membership, transaksi, check-in masih lokal.
- `src/lib/api.js` sengaja tetap ada walau tak terpakai tanpa `VITE_API_URL` — jangan dihapus, itu bagian dari rancangan fallback.
- Chatbot di `src/lib/chatbot.js` adalah **keyword matcher statis**, dan tetap jadi fallback. Panggilan ke `chatbot/` (service Python) ada di `src/lib/chatbotApi.js`, lewat `VITE_CHATBOT_URL`. Jangan campur keduanya dalam satu file.
- Khusus frontend, isi `.env` dengan variabel awalan `VITE_` saja (`VITE_API_URL`, `VITE_DEMO_MEMBER_EMAIL`, dst). Pakai `.env.local` supaya tidak ter-commit.

## Backend

- **Semua route dipasang di `routes/index.js`**, jadi semuanya pakai prefix `/api/v1`.
- Env diload manual: `--env-file-if-exists=.env` di `dev`/`start`, dan `prisma.config.js` pakai `process.loadEnvFile('.env')` karena Prisma CLI tidak baca `.env` sendiri.
- Dua connection string Supabase **tidak boleh ditukar**: `DATABASE_URL` (port 6543, pooler, dipakai app lewat `@prisma/adapter-pg`) dan `DIRECT_URL` (port 5432, dipakai migrasi). Ambil dari Supabase: **Connect → ORM → Prisma**.
- `src/db.js` mengekspor **satu instance `PrismaClient`**. Jangan bikin instance baru — komentar di file itu sendiri bilang koneksinya bisa habis.
- Hapus paket = soft delete (`isActive: false`), karena data dipakai riwayat membership.
- Response envelope `{ status, message?, data? }`, `message` dalam Bahasa Indonesia dan aman ditampilkan ke staff. ID selalu UUID, uang integer rupiah, tanggal WITA (`src/utils/date.js`), timestamp UTC. Kontrak lengkap di `docs/api-contract.md`.
- Validasi body lewat Joi + `validateBody` (lihat `packages.routes.js` untuk pola).
- Schema: **jangan pakai `npx prisma migrate dev`**. Database Supabase dipakai bareng, dan perintah itu bisa minta reset yang menghapus semua data. Ikuti langkah di `backend/README.md` bagian *Changing the schema*. `npm install` otomatis `prisma generate` (postinstall, enggak butuh DB). Seed butuh `SEED_ADMIN_PASSWORD` dan jalankan via `npx prisma db seed` (config seed ada di `prisma.config.js`).

## Chatbot

- Env: conda env `ml-dl` (Python 3.11). Pakai itu, bukan system Python.
- Folder `chatbot/models/` **besar (2,8 GB) dan di-gitignore**. `chatbot.py` memuat dari `models/Transformers/indobert_intent/`. Kalau folder kosong, jalankan `intent.ipynb` dari atas ke bawah untuk menghasilkannya.
- `chatbot/.env` butuh `GEMINI_API_KEY`; `GEMINI_MODEL_ID` opsional.
- `intent.ipynb` disimpan **berserta output**. Rerun penuh merubah ratusan baris (execution_count + progress bar), jadi commit hanya jika ada perubahan source; buang output dulu kalau diff didominasi noise.
- Dataset pitfall (data duplikat antar file, cell yang reload file ketimbang variabel) tercatat di `chatbot/README.md` bagian "Pitfall data" — baca sebelum megang dataset.
- `rekomendasi_model.ipynb` melatih model rekomendasi, tapi `chatbot.py` untuk rekomendasi pakai **Gemini + slot filling**, bukan model itu.

## Git

- Jangan kerja langsung di `main`. Branch: `feat/`, `fix/`, `docs/`, `refactor/`. Contoh: `feat/checkin-verifikasi`, `refactor/hapus-owner`.
- Format commit: `<jenis>(<area>): <ringkasan>`, area yang umum `frontend`, `backend`, `docs`. Contoh: `docs(backend): perbarui kontrak API sesuai harga asli dan data member`.
- Tunggu job CI hijau sebelum merge PR.
- Jangan commit `.env`, `dist/`, `node_modules/`. Frontend: jalankan `npm run build` + `npm run check:secrets` dulu supaya tidak menunggu CI.

## Jangan diintervensi

- `.harness/` adalah konfigurasi OpenCode harness (pipeline build), bukan konfigurasi aplikasi.
- `docs/erd.dbml` + `docs/shift-recap-design.md` adalah dokumen spesifikasi yang melandasi API dan schema. `docs/api-contract.md` statusnya draft v0.3, masih "waiting for review by the frontend".

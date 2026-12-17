# Gopa Gym

Aplikasi membership Gopa Gym: frontend (React 18 + Vite 5 + Tailwind CSS 3), backend (Express 5 + Prisma + PostgreSQL di Supabase), dan chatbot (Python + IndoBERT + Gemini) sebagai layanan terpisah.

## Struktur folder

```
frontend/   aplikasi web (React + Vite)
backend/    REST API (Express + Prisma)
chatbot/    layanan chat asisten virtual (Python, IndoBERT + Gemini)
.github/    pipeline CI
```

Kontrak API antara frontend dan backend ada di [docs/api-contract.md](docs/api-contract.md). Panduan lengkap backend ada di [backend/README.md](backend/README.md), sedangkan detail chatbot ada di [chatbot/README.md](chatbot/README.md).

## Prasyarat

- Node.js 22 untuk backend, Node.js 20 untuk frontend (sesuai CI)
- npm
- Python 3.11 untuk chatbot (conda env `ml-dl`), hanya jika mengerjakan bagian chatbot
- Akun Supabase, hanya jika ingin menjalankan backend dengan database
- API key Google AI Studio (`GEMINI_API_KEY`) dan token Hugging Face, hanya untuk chatbot

## Frontend

Semua perintah dijalankan di folder `frontend/`.

```bash
cd frontend
npm ci
npm run dev            # dev server Vite
npm run build          # build produksi ke dist/
npm run preview        # preview hasil build
npm run check:secrets  # cek kredensial yang ter-commit
```

Variabel environment opsional (dibaca di `frontend/src/lib/config.js`), misalnya `VITE_DEMO_MEMBER_EMAIL` dan `VITE_DEMO_MEMBER_PASSWORD`. Jika tidak diisi, nilai default demo dipakai. Jangan commit file `.env` berisi nilai asli.

### Mode data

- **Tanpa backend** (default): `VITE_API_URL` kosong. Semua data disimpan di browser (localStorage).
- **Dengan backend**: isi `VITE_API_URL` di `frontend/.env.local`, contoh `VITE_API_URL=http://localhost:3000`. Saat ini hanya **paket** yang diambil dari backend. Anggota, membership, transaksi, dan check-in masih lokal.

## Backend

Semua perintah dijalankan di folder `backend/`.

1. Install dependensi:

   ```bash
   npm install
   ```

2. Salin `.env.example` menjadi `.env`, lalu isi `DATABASE_URL` dan `DIRECT_URL` dari Supabase (menu **Connect → ORMs → Prisma**). Isi `SEED_ADMIN_PASSWORD` jika ingin menjalankan seed.

3. Terapkan migrasi dan isi data contoh:

   ```bash
   npx prisma migrate deploy
   npx prisma db seed
   ```

4. Jalankan server:

   ```bash
   npm run dev
   ```

5. Cek server: buka `http://localhost:3000/api/v1/health`. Responsnya harus `status: success`.

Jika `/api/v1/packages` mengembalikan error 500 dengan pesan `client password must be a string`, berarti `.env` belum diisi atau `DATABASE_URL` kosong.

## Chatbot

Layanan chat asisten virtual yang berdiri sendiri (bukan bagian dari backend Express), dipakai frontend lewat HTTP. Alurnya: teks user → klasifikasi intent dengan IndoBERT → guardrail medis → jawaban dari template statis, knowledge base (lewat Gemini), atau slot filling rekomendasi program latihan.

```bash
cd chatbot
pip install -r requirements.txt      # Python 3.11
uvicorn chatbot_api:app --port 8000  # API, butuh GEMINI_API_KEY + akses model
python chatbot.py                    # CLI untuk coba-coba lokal
```

Endpoint utama:

```
GET  /health   -> {"status": "ok"}
POST /chat     -> {"session_id", "intent", "confidence", "jawaban"}
# payload: {"message": "harga paket?", "session_id": "opsional"}
```

Model IndoBERT tidak ikut repo (`.gitignore`): di lokal diambil dari `models/Transformers/indobert_intent/`, di deploy dari Hugging Face (`CHATBOT_MODEL_NAME`, repo private perlu `HF_TOKEN`). Deploy produksi memakai VPS dengan start command `chatbot/Procfile` (uvicorn), bukan Docker.

Detail teknis (routing, 14 intent, slot filling, konfigurasi env, deploy, troubleshooting) ada di [chatbot/README.md](chatbot/README.md).

## CI/CD

Pipeline ada di `.github/workflows/ci.yml` dan berjalan di GitHub Actions. Ada dua job: `verify` untuk frontend dan `verify-backend` untuk backend.

### Kapan berjalan

- `push` ke branch `main`
- `pull_request` (semua branch)
- manual lewat `workflow_dispatch` di tab Actions

Jika ada run baru untuk branch yang sama, run lama otomatis dibatalkan (`concurrency`).

### Tahapan job `verify` (ubuntu-latest, timeout 15 menit)

1. **Checkout** repo.
2. **Setup Node 20** dengan cache npm berdasarkan `frontend/package-lock.json`.
3. **`npm ci`** di `frontend/`.
4. **`npm run check:secrets`**: memindai file yang ter-track di git. Job gagal jika:
   - ada file `.env` (selain `*.example`) yang ter-track, atau
   - ada baris berbentuk `password=...`, `secret: "..."`, `token=...`, `api_key=...`, dan sejenisnya dengan nilai yang bukan placeholder.

   Nilai placeholder seperti `change-me`, `example`, `demo`, atau referensi `process.env` / `import.meta.env` diabaikan.

5. **`npm run build`** di `frontend/`.
6. **Upload artifact `dist`** (disimpan 7 hari).

### Yang belum ada

- Tidak ada tahap deploy. Hasil build hanya tersedia sebagai artifact di GitHub Actions.
- Tidak ada test otomatis. Belum ada script `test` di `frontend/package.json` maupun `backend/package.json`.
- Migrasi dan seed database tidak dijalankan di CI, karena butuh database Supabase.
- Chatbot tidak punya job CI (tidak ada lint/test Python); verifikasi masih manual dengan menjalankan `/health` dan `/chat`.

### Job `verify-backend` (ubuntu-latest, timeout 10 menit)

1. **Checkout** repo.
2. **Setup Node 22** dengan cache npm berdasarkan `backend/package-lock.json`.
3. **`npm ci`** di `backend/`. Ini juga menjalankan `prisma generate`, yang tidak butuh koneksi database.
4. **`npm run lint`** di `backend/`.

## Panduan git

### Nama branch

Gunakan awalan sesuai jenis perubahan, diikuti nama singkat dengan tanda hubung:

| Awalan | Untuk |
|---|---|
| `feat/` | fitur baru, contoh `feat/checkin-verifikasi` |
| `fix/` | perbaikan bug, contoh `fix/session-sessionstorage` |
| `docs/` | perubahan dokumentasi, contoh `docs/shift-recap-design` |
| `refactor/` | perubahan kode tanpa mengubah perilaku, contoh `refactor/hapus-owner` |

Jangan langsung bekerja di `main`.

### Format commit

Gunakan format [Conventional Commits](https://www.conventionalcommits.org/):

```
<jenis>(<area>): <ringkasan singkat>
```

Contoh dari riwayat repo:

- `feat(backend): import the backend dari repo muscle-memo`
- `docs(backend): perbarui kontrak API sesuai harga asli dan data member`
- `refactor: hapus peran owner dan halaman settings`

Area yang umum: `frontend`, `backend`, `docs`. Jika perubahan butuh penjelasan, tambahkan baris kosong lalu isi detailnya.

### Langkah membuat pull request

1. Pastikan branch sudah terbarui dari `main`:

   ```bash
   git checkout main
   git pull
   git checkout -b feat/nama-fitur
   ```

2. Kerjakan perubahan, lalu commit:

   ```bash
   git add <file>
   git commit -m "feat(frontend): ringkasan perubahan"
   ```

3. Push branch:

   ```bash
   git push -u origin feat/nama-fitur
   ```

4. Buka pull request ke `main` lewat GitHub. Tautan muncul di output `git push`, atau buka tab **Pull requests** lalu klik **New pull request**.

5. Tunggu job `verify` hijau sebelum merge.

6. Setelah merge, `main` diperbarui. Hapus branch lama jika sudah tidak dipakai.

### Hal yang perlu diperhatikan

- Jika halaman compare bilang "There isn't anything to compare", berarti branch tidak punya perubahan dibanding `main`. Commit dulu perubahan barunya.
- Jangan commit file `.env`, `dist/`, atau `node_modules/`.
- Sebelum commit, jalankan `npm run build` dan `npm run check:secrets` di `frontend/`, supaya tidak menunggu CI.

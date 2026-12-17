# Chatbot Gopa Gym (CLI + API)

Layanan chat asisten virtual Gopa Gym. Jalur: teks user → guardrail medis → klasifikasi
intent (IndoBERT) → routing → jawaban dari template statis, knowledge base lewat Gemini,
atau slot filling rekomendasi. Satu pesan = satu intent.

Ada dua entry point yang berbagi logika yang sama:

- `chatbot_api.py` — HTTP API (FastAPI), dipakai frontend, **self-contained** (semua fungsi ada di file ini, tanpa `import chatbot`).
- `chatbot.py` — CLI interaktif untuk mencoba logika di lokal; model dimuat dari folder `models/`.

## Menjalankan (API)

Python 3.11, dari folder `chatbot/`:

```bash
pip install -r requirements.txt
uvicorn chatbot_api:app --host 0.0.0.0 --port 8000 --reload
# docs interaktif: http://127.0.0.1:8000/docs
```

## Menjalankan (CLI)

```bash
python chatbot.py
```

Loop interaktif: ketik pesan, lihat intent + confidence + jawaban, ketik `exit` untuk
keluar. CLI memuat model dari `models/Transformers/indobert_intent/` (lihat bagian
Model intent), bukan dari Hugging Face.

## Konfigurasi

File `.env` di folder ini (tidak ikut commit) untuk pemakaian lokal; di Railway isi
sebagai service **variables**.

| Variabel               | Wajib | Dipakai di | Keterangan |
|------------------------|-------|------------|------------|
| `GEMINI_API_KEY`       | ya    | CLI + API  | API key Google AI Studio untuk generasi jawaban |
| `GEMINI_MODEL_ID`      | tidak | CLI + API  | Default `gemini-3.5-flash-lite` |
| `CHATBOT_MODEL_NAME`   | tidak | API        | Repo HF atau path lokal model intent. Default `kabomba/gopa-gym-indobert-intent` |
| `HF_TOKEN`             | ya (repo private) | API | Token Hugging Face read; dipakai saat mengunduh model |
| `CHATBOT_CORS_ORIGINS` | tidak | API        | Daftar origin dipisah koma. Default `*` |

Tanpa `GEMINI_API_KEY`, intent tetap diklasifikasi; hanya jawaban intent yang butuh
Gemini yang diganti pesan "konfigurasi belum tersedia", bukan error.

`CHATBOT_MODEL_NAME` **jangan** diisi path relatif saat deploy (`models/...` tidak ada
di container) — isi repo HF atau kosongkan untuk memakai default. Lihat Troubleshooting.

## Model intent

Model inferensi: **IndoBERT fine-tuned** (base `indobenchmark/indobert-base-p1`),
14 kelas intent, `max_length=128`, ±497 MB (fp32). Label (`config.json`):

```
cek_membership, daftar_member, di_luar_topik, info_fasilitas, info_harga_paket,
info_lokasi_jam_buka, info_member_wanita, info_suplemen, jam_ramai, keluhan,
minta_rekomendasi, perpanjang_member, sapaan, tanya_diet_kesehatan
```

Sumber model:

- **Lokal / CLI**: `models/Transformers/indobert_intent/` (hasil `intent.ipynb`).
- **API**: diunduh saat startup dari repo HF `kabomba/gopa-gym-indobert-intent`
  (private, 6 file), lewat `from_pretrained(CHATBOT_MODEL_NAME, token=HF_TOKEN)`.
  File ikut ter-cache di `~/.cache/huggingface`, jadi restart berikutnya tidak
  mengunduh ulang selama filesystem container bertahan.

Folder `models/` (~3,3 GB) tidak ikut commit (ada di `chatbot/.gitignore`);
`models/indobert_checkpoints` adalah checkpoint training (optimizer state), tidak
dipakai inferensi. Model yang diunggah ke HF hanya berisi `config.json`,
`model.safetensors` (497 MB), tokenizer, dan `training_args.bin`.

Model dibuat dengan menjalankan `intent.ipynb` dari atas ke bawah
(`trainer.save_model()` / `tokenizer.save_pretrained()`). Data latih: `data/intent/`
(5 file `.xlsx` + 1 `.csv`); notebook menggabungkan **5 file** — 4 `.xlsx` +
`gopa_gym_intent_dataset_batch7_2100.csv`; `Dataset Intent Gopa Gym (14 Intent - Variasi
& Typo).xlsx` tidak ikut. Duplikat `teks` dibuang (496 baris), split 80/20 stratified
(`random_state=42`), 10% data latih disisihkan untuk validasi.

Hasil evaluasi test (2.041 baris):

| Model                  | Accuracy | Macro F1 |
|------------------------|----------|----------|
| IndoBERT (dipakai)     | 0.9868   | 0.9868   |
| TF-IDF + LinearSVC     | 0.9809   | 0.9809   |
| TF-IDF + ComplementNB  | 0.9530   | 0.9527   |
| TF-IDF + MultinomialNB | 0.9451   | 0.9448   |
| TF-IDF + LogisticReg   | 0.9402   | 0.9405   |

IndoBERT dipilih meski LinearSVC setara: IndoBERT memakai teks mentah, jadi ejaan,
typo, dan kapitalisasi tetap utuh. Baseline TF-IDF tidak dipakai di service; artefaknya
(`models/intent_model_svc.joblib`) hanya hasil notebook.

Fine-tune config (`intent.ipynb`): lr `2e-5`, batch `16`, 5 epoch,
`metric_for_best_model=eval_f1_macro`, `load_best_model_at_end=True`, seed 42.

## Knowledge base

`gopa_gym_knowledge_base.md`. Tiap section diawali header `# Intent: <nama_intent>`
dan berisi fakta/jawaban untuk intent tersebut — 14 section, cocok dengan label model.
`parse_knowledge_base()` memecahnya jadi mapping `intent → konteks` (backslash di nama
header dibuang). Kalau file tidak ditemukan, mapping kosong dan jawaban knowledge base
jatuh ke pesan "informasi belum tersedia".

## Alur jawaban (`route_chat`)

1. **Sesi rekomendasi aktif** → isi slot berikutnya (lihat Slot filling).
2. **Guardrail medis** — regex `MEDICALLY_SENSITIVE` (`jantung`, `pasca operasi`,
   `kanker`, `diabetes`, `stroke`, `epilepsi`, dst.) → jawaban template anjuran
   konsultasi dokter. Gemini **tidak** dipanggil, confidence dipaksa `1.0`.
3. **Prediksi intent + confidence** dari IndoBERT (`softmax` → `argmax`).
4. `confidence < 0.5` → jawaban default berisi pilihan topik.
5. Intent `sapaan` / `di_luar_topik` / `keluhan` → template statis.
6. Intent `minta_rekomendasi` → mulai slot filling.
7. Intent knowledge base (`cek_membership`, `daftar_member`, `info_fasilitas`,
   `info_harga_paket`, `info_lokasi_jam_buka`, `info_member_wanita`, `info_suplemen`,
   `jam_ramai`, `perpanjang_member`, `tanya_diet_kesehatan`) → section KB dikirim ke
   Gemini dengan instruksi "jawab hanya dari konteks".
8. Intent lain → jawaban default.

Catatan implementasi: `route_chat` mengembalikan dict `{intent, confidence, jawaban}`;
state percakapan **tidak** dibawa antar request kecuali lewat parameter
`recommendation_state` yang diisi API dari cache session.

### Slot filling `minta_rekomendasi`

Enam slot berurutan, tiap slot punya 3 variasi pertanyaan (`RECOMMENDATION_QUESTIONS`,
dipilih acak):

| Slot | Validasi |
|---|---|
| `tinggi_cm` | angka 100–250 |
| `berat_kg` | angka 30–300 |
| `usia` | angka 10–100 |
| `frekuensi_minggu` | angka 1–7 |
| `tujuan` | teks bebas |
| `cedera` | teks bebas |

Ketik `batal` / `cancel` / `keluar` untuk membatalkan. Jawaban di luar rentang tidak
mengisi slot, tapi mengulang pertanyaan. Setelah 6 slot lengkap, BMI dihitung di kode
(kategori: kurang / normal / kelebihan / obesitas), lalu data slot + konteks KB
`minta_rekomendasi` dikirim ke Gemini untuk menyusun program latihan; state sesi
dikosongkan.

## API (FastAPI)

```bash
uvicorn chatbot_api:app --host 0.0.0.0 --port 8000 --reload
```

Endpoint:

```
GET  /health   -> {"status": "ok"}
POST /chat     -> {"session_id", "intent", "confidence", "jawaban"}
# docs interaktif: http://127.0.0.1:8000/docs
```

Payload:

```json
{ "message": "harga paket?", "session_id": "opsional" }
```

Perilaku:

- `session_id` opsional. Kalau kosong, API membuat UUID hex baru dan mengembalikannya;
  kirim nilai yang sama di setiap turn agar slot filling berlanjut.
- Jalan cepat setelah dideploy: `curl https://<domain>/health` (harus `{"status":"ok"}`),
  lalu `POST /chat` dengan `{"message":"halo"}`. Kalau `/chat` membalas `405`, method-nya
  bukan `POST` atau URL pakai `http://` (Railway 301).
- Session disimpan **di memori proses** (`sessions` dict, TTL 30 menit, dibersihkan saat
  request masuk). Restart/redeploy atau multi-replica membuat state hilang.
- Batas pesan 500 karakter. Pesan kosong atau terlalu panjang dibalas template
  `jawaban` dengan `intent: ""`, **bukan** error 4xx.
- CORS: `allow_origins` dari `CHATBOT_CORS_ORIGINS` (default `*`), method `GET`/`POST`,
  header `Content-Type` saja. CORS hanya berlaku di browser — curl/Postman tidak terpengaruh.
- Model dimuat sekali saat import modul (startup), bukan per request.

## Deploy (Railway)

Deploy memakai **Nixpacks + `Procfile`**, bukan Dockerfile:

```
web: uvicorn chatbot_api:app --host 0.0.0.0 --port $PORT
```

Konfigurasi di dashboard Railway:

| Setting | Nilai |
|---|---|
| Root Directory | `chatbot` |
| Variables | `GEMINI_API_KEY`, `HF_TOKEN`, `CHATBOT_MODEL_NAME` (opsional), `GEMINI_MODEL_ID` (opsional), `CHATBOT_CORS_ORIGINS` (opsional) |
| Healthcheck Path | `/health` |
| Replicas | **1** (session in-memory; jangan autoscale) |

Catatan build:

- `requirements.txt` memakai `--extra-index-url https://download.pytorch.org/whl/cpu` +
  `torch==2.6.0+cpu`. Railway tidak punya GPU; versi PyPI biasa menarik dependensi CUDA
  (~2–3 GB). Torch CPU ±190 MB (terpasang ±711 MB).
- Model (±497 MB) diunduh saat **startup**, bukan saat build. Cold start pertama lebih
  lambat; naikkan healthcheck timeout bila perlu.
- `google-genai` dipin ke `3.3.0`. Versi 3.9.x memakai `httpx2` dan melempar
  `RuntimeError: Cannot send a request, as the client has been closed` saat dipanggil
  dari endpoint sync FastAPI.

## Troubleshooting

| Gejala | Sebab | Perbaikan |
|---|---|---|
| `OSError: Repo id must be in the form 'repo_name' or 'namespace/repo_name': 'models/...'` | `CHATBOT_MODEL_NAME` diisi path lokal yang tidak ada di container | hapus variabelnya (default repo HF) atau isi `kabomba/gopa-gym-indobert-intent` |
| `401`/`OSError` saat unduh model | repo HF private, `HF_TOKEN` kosong/invalid | set `HF_TOKEN` sebagai service variable |
| `RuntimeError: ... client has been closed` | `google-genai` versi baru | pastikan `google-genai==3.3.0` |
| `405 Method Not Allowed` | request `GET` ke `/chat`, atau URL `http://` (Railway 301) | pakai `POST` dan `https://` |
| Jawaban "konfigurasi belum tersedia" | `GEMINI_API_KEY` kosong | isi variable, redeploy |
| Slot filling tiap turn balik ke pertanyaan pertama | `session_id` tidak dikirim / berubah, atau proses restart | kirim `session_id` yang sama dari response sebelumnya |

## Integrasi frontend

Frontend memanggil API ini lewat `frontend/src/lib/chatbotApi.js` (alamat dari `VITE_CHATBOT_URL`). Kalau variabel itu kosong, frontend memakai keyword matcher statis di `frontend/src/lib/chatbot.js` sebagai fallback.
Saat disambungkan ke service ini: kirim `message` + `session_id` ke `POST /chat`,
tampilkan `jawaban`, simpan `session_id` per percakapan. Auth, penyimpanan session
multi-worker (Redis), dan pemisahan kuota Gemini belum dikerjakan.

## Pitfall data

- Dataset intent punya **duplikat antar file**; notebook membuang 496 baris `teks`
  duplikat sebelum split. Angka akurasi di atas belum tentu tercermin di trafik nyata.
- Beberapa cell **me-reload file** (`data/Preprocess/*.csv`) alih-alih memakai variabel
  di memori, jadi urutan eksekusi berpengaruh. Kalau hasil export terlihat janggal,
  jalankan notebook dari cell pertama, bukan per cell.
- `intent.ipynb` disimpan beserta output; rerun penuh mengubah ratusan baris
  (`execution_count` + progress bar). Commit hanya kalau ada perubahan source.

## Struktur folder

```
chatbot_api.py                      # HTTP API (FastAPI), self-contained
chatbot.py                          # CLI + router, model dari models/
Procfile                            # start command Railway (Nixpacks)
intent.ipynb                        # Training IndoBERT + baseline TF-IDF
rekomendasi_model.ipynb             # Training model rekomendasi (eksperimen; service pakai Gemini)
gopa_gym_knowledge_base.md          # Knowledge base 14 intent
requirements.txt                    # torch CPU, fastapi, uvicorn, google-genai 3.3.0
data/intent/                        # Dataset intent (5 xlsx + 1 csv)
data/Preprocess/                    # Hasil antara notebook (EDA + clean)
data/rekomendasi/                   # Dataset rekomendasi (notebook)
.env.example                        # Contoh variabel (aman ikut commit); aslinya .env
.env                                # Tidak ikut commit
models/                             # Artefak model (~3,3 GB), tidak ikut commit
```

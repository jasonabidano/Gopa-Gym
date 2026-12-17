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

File `.env` di folder ini (tidak ikut commit) untuk pemakaian lokal; di server (VPS)
set sebagai environment variable layanan.

| Variabel               | Wajib | Dipakai di | Keterangan |
|------------------------|-------|------------|------------|
| `GEMINI_API_KEY`       | salah satu | CLI + API | API key utama Google AI Studio |
| `BACKUP_GEMINI_API_KEY` | tidak | CLI + API | Dicoba otomatis jika key utama gagal; set keduanya untuk fallback |
| `GEMINI_MODEL_ID`      | tidak | CLI + API  | Default `gemini-3.5-flash-lite` |
| `CHATBOT_MODEL_NAME`   | tidak | API        | Repo HF atau path lokal model intent. Default `kabomba/gopa-gym-indobert-intent` |
| `HF_TOKEN`             | ya (repo private) | API | Token Hugging Face read; dipakai saat mengunduh model |
| `CHATBOT_CORS_ORIGINS` | tidak | API        | Daftar origin dipisah koma. Default `*` |

Untuk intent yang membutuhkan Gemini, service mencoba `GEMINI_API_KEY` terlebih
dahulu lalu `BACKUP_GEMINI_API_KEY` jika request gagal. Jika tidak ada key yang
tersedia atau keduanya gagal, API mengembalikan HTTP `503` dengan `detail` yang aman
ditampilkan ke pengguna; frontend sebaiknya menampilkan pesan tersebut dan
menyediakan opsi coba lagi. CLI menampilkan error yang sama tanpa membocorkan key.

`CHATBOT_MODEL_NAME` **jangan** diisi path relatif saat deploy (`models/...` tidak ada
di container) — isi repo HF atau kosongkan untuk memakai default. Lihat Troubleshooting.

## Model intent dan training

Masalah yang ditangani: mengklasifikasikan pertanyaan pengguna Gopa Gym ke intent
yang sesuai agar chatbot dapat memilih respons statis, konteks knowledge base, atau
alur rekomendasi. [intent.ipynb](./intent.ipynb) membandingkan baseline machine
learning dengan IndoBERT dan menyimpan model baseline serta model hasil tuning.

Model klasifikasi: **IndoBERT fine-tuned**, menggunakan base
[`indobenchmark/indobert-base-p1`](https://huggingface.co/indobenchmark/indobert-base-p1),
14 kelas intent, `max_length=128`. Label:

```
cek_membership, daftar_member, di_luar_topik, info_fasilitas, info_harga_paket,
info_lokasi_jam_buka, info_member_wanita, info_suplemen, jam_ramai, keluhan,
minta_rekomendasi, perpanjang_member, sapaan, tanya_diet_kesehatan
```

### Dataset dan sumber

Notebook menggabungkan tujuh file lokal di `data/intent/`:

- `Dataset Intent Chatbot Gopa Gym - 2100 Baris.xlsx`
- `Dataset Intent Chatbot Gopa Gym - Batch 4 - 2100 Baris.xlsx`
- `dataset_intent_dummy_variasi_typo-v2.xlsx`
- `gopa_gym_intent_dataset_batch6_2100.xlsx`
- `gopa_gym_intent_dataset_batch7_2100.csv`
- `gopa_gym_intent_dataset_batch8_2100.xlsx`
- `gopa_gym_intent_dataset_batch9_2100.xlsx`

`Dataset Intent Gopa Gym (14 Intent - Variasi & Typo).xlsx` dibaca notebook tetapi
tidak dimasukkan ke dataset gabungan. Seluruh dataset intent yang digunakan bersifat
statis dan dibuat secara sintetis dengan AI/LLM; dataset bukan kumpulan percakapan
pengguna nyata dan tidak diperbarui secara otomatis. Kolom `sumber` tidak terisi
untuk semua baris, tetapi asal data keseluruhan tetap sintetis.

Dataset gabungan berjumlah 14.700 baris; setelah 295 duplikat kolom `teks` dibuang,
tersisa 14.405 baris dan 14 intent. Karena data sintetis, hasil evaluasi model
mengukur performa pada contoh buatan tersebut dan belum tentu mencerminkan variasi
atau distribusi pertanyaan anggota gym di penggunaan nyata.

Sumber tambahan preprocessing: [kamus slang Bahasa Indonesia](https://github.com/nasalsabila/kamus-alay)
dan daftar stopword dari [library Sastrawi](https://github.com/har07/PySastrawi).
Generasi jawaban pada service memakai [Gemini API](https://ai.google.dev/gemini-api/docs).
Tidak ada dataset publik eksternal lain yang digabung ke data intent.

### Preprocessing dan pembagian data

Untuk baseline TF-IDF, notebook mengubah teks menjadi lowercase, menormalisasi slang
ke bentuk formal, menghapus stopword dan emoji, lalu merapikan spasi. IndoBERT
menggunakan teks asli tanpa preprocessing tersebut. Dataset dibagi secara stratified:
80% train dan 20% test; 10% dari bagian train dipisahkan lagi untuk validasi.
Hasil pembagian: 10.371 train, 1.153 validasi, dan 2.881 test.

Jumlah contoh per intent setelah deduplikasi berkisar 1.016–1.043, sehingga kelas
relatif seimbang. Tidak dilakukan oversampling/undersampling; split stratified
digunakan untuk mempertahankan proporsi kelas.

### Perbandingan baseline pada holdout test

Semua baseline berikut dievaluasi pada test set yang sama (2.881 baris). Macro F1
untuk model scikit-learn dibulatkan dua desimal sesuai `classification_report` pada
output notebook.

| Model | Accuracy | Macro F1 |
|---|---:|---:|
| IndoBERT baseline | 0.9872 | 0.99 |
| TF-IDF + LinearSVC | 0.9760 | 0.98 |
| TF-IDF + ComplementNB | 0.9393 | 0.94 |
| TF-IDF + MultinomialNB | 0.9271 | 0.93 |
| TF-IDF + Logistic Regression | 0.9209 | 0.92 |

IndoBERT baseline memperoleh hasil tertinggi pada holdout test. LinearSVC merupakan
baseline klasik terkuat. Model klasik menerima `clean_teks`, sedangkan IndoBERT
menerima teks asli.

### Hasil tuning IndoBERT

Tuning memilih konfigurasi berdasarkan Macro F1 pada validation set, bukan test set.
Empat kombinasi learning rate dan epoch menghasilkan:

| Learning rate | Epoch | Validation accuracy | Validation Macro F1 |
|---:|---:|---:|---:|
| `2e-5` | 3 | 0.9818 | 0.9818 |
| `2e-5` | 5 | **0.9827** | **0.9827** |
| `3e-5` | 3 | 0.9827 | 0.9826 |
| `3e-5` | 5 | 0.9801 | 0.9801 |

Konfigurasi terpilih adalah `learning_rate=2e-5`, 5 epoch, batch size 16, dengan
`eval_f1_macro` sebagai metrik pemilihan checkpoint. Model final dilatih ulang
menggunakan konfigurasi tersebut dan output notebook menunjukkan penyimpanan ke
`models/tuned/Transformers/indobert_intent/`. **Nilai validation di atas bukan hasil
evaluasi test model final**; test score setelah tuning final belum dicatat.

Model dan artefak dari notebook:

- IndoBERT baseline: `models/baseline/Transformers/indobert_intent/`
- IndoBERT tuned: `models/tuned/Transformers/indobert_intent/`
- TF-IDF + LinearSVC tuned: `models/tuned/model_svc_tuned.pkl`
- TF-IDF + Logistic Regression tuned: `models/tuned/model_logreg_tuned.pkl`
- TF-IDF + MultinomialNB tuned: `models/tuned/model_multinominalnb_tuned.pkl`
- TF-IDF + ComplementNB tuned: `models/tuned/model_complementnb_tuned.pkl`

Folder `models/` tidak ikut commit. Artefak tuned notebook tidak otomatis mengganti
model service: CLI saat ini membaca `models/Transformers/indobert_intent/`, sedangkan
API mengunduh `kabomba/gopa-gym-indobert-intent` dari Hugging Face saat startup.
Untuk memakai model tuned di service, model perlu dipasang pada konfigurasi/path yang
dibaca service atau diunggah ke repo Hugging Face lalu dipilih lewat
`CHATBOT_MODEL_NAME`; hasil tuning lokal belum otomatis menjadi model deploy.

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

Base URL lokal: `http://localhost:8000`. Di production, gunakan URL service HTTPS.

```bash
uvicorn chatbot_api:app --host 0.0.0.0 --port 8000 --reload
```

### `GET /health`

Memeriksa apakah service aktif.

**Response `200 OK`:**

```json
{ "status": "ok" }
```

### `POST /chat`

Mengirim satu pesan ke chatbot. Gunakan `Content-Type: application/json`.

**Request body:**

```json
{
  "message": "Apa saja fasilitas di Gopa Gym?",
  "session_id": "opsional-id-sesi"
}
```

| Field | Tipe | Wajib | Keterangan |
|---|---|---:|---|
| `message` | string | ya | Pesan pengguna; spasi di awal/akhir dihapus. Maksimum 500 karakter setelah di-trim. |
| `session_id` | string atau `null` | tidak | ID sesi dari response sebelumnya. Jika tidak diberikan atau `null`, server membuat ID baru. |

**Response `200 OK`:**

```json
{
  "session_id": "e3af20e07d0c4c6a9c8b7f5a2d1e4c30",
  "intent": "info_fasilitas",
  "confidence": 0.97,
  "jawaban": "..."
}
```

| Field | Tipe | Keterangan |
|---|---|---|
| `session_id` | string | ID yang harus dikirim kembali untuk melanjutkan sesi yang sama. |
| `intent` | string | Label intent hasil routing. Kosong (`""`) untuk input kosong atau terlalu panjang. |
| `confidence` | number | Confidence classifier; `0.0` untuk input kosong atau terlalu panjang. |
| `jawaban` | string | Jawaban atau pesan validasi chatbot. |

**Contoh request:**

```bash
curl -X POST http://localhost:8000/chat \
  -H 'Content-Type: application/json' \
  -d '{"message":"Apa saja fasilitas di Gopa Gym?"}'
```

**Status dan error:**

| HTTP status | Kondisi | Bentuk response |
|---|---|---|
| `200 OK` | Pesan berhasil diproses, atau pesan kosong/lebih dari 500 karakter | Objek response di atas. Input tidak valid pada level pesan diberi `intent: ""`, `confidence: 0.0`, dan penjelasan di `jawaban`. |
| `422 Unprocessable Entity` | JSON tidak valid atau field `message` hilang/bukan string | Format error validasi FastAPI (`detail`). |
| `503 Service Unavailable` | Gemini dibutuhkan tetapi key tidak dikonfigurasi atau semua key yang tersedia gagal | `{ "detail": "..." }`; frontend dapat menampilkan `detail` dan menawarkan coba lagi. |

Contoh `503`:

```json
{ "detail": "Layanan jawaban AI sedang tidak tersedia. Silakan coba lagi nanti." }
```

Error `503` dapat pula berisi pesan aman bahwa layanan belum dikonfigurasi. Jangan
mengasumsikan response error memiliki field `jawaban`; baca `detail` untuk response
non-`200`.

**Perilaku sesi dan integrasi:**

- Simpan `session_id` dari response dan kirim kembali pada setiap pesan dalam
  percakapan yang sama. Tanpa ID yang sama, slot filling rekomendasi akan dimulai
  sebagai sesi baru.
- Rekomendasi mengumpulkan enam slot secara bertahap. Pengguna dapat membatalkan
  dengan `batal`, `cancel`, atau `keluar`; jika Gemini gagal saat menghasilkan hasil
  akhir, state dipertahankan agar permintaan dapat dicoba lagi.
- Sesi disimpan **di memori proses**, memiliki TTL 30 menit, dan sesi kedaluwarsa
  dibersihkan saat request masuk. Restart/redeploy atau menjalankan lebih dari satu
  replica dapat menghilangkan state; deployment saat ini sebaiknya satu replica.
- CORS memakai `CHATBOT_CORS_ORIGINS` (default `*`), mengizinkan method `GET` dan
  `POST`, serta header `Content-Type`. CORS berlaku untuk browser, bukan curl/Postman.
- Model intent dimuat sekali saat modul API diimpor/startup, bukan pada setiap request.
- Dokumentasi interaktif tersedia di `http://localhost:8000/docs`.


## Troubleshooting

| Gejala | Sebab | Perbaikan |
|---|---|---|
| `OSError: Repo id must be in the form 'repo_name' or 'namespace/repo_name': 'models/...'` | `CHATBOT_MODEL_NAME` diisi path lokal yang tidak ada di container | hapus variabelnya (default repo HF) atau isi `kabomba/gopa-gym-indobert-intent` |
| `401`/`OSError` saat unduh model | repo HF private, `HF_TOKEN` kosong/invalid | set `HF_TOKEN` sebagai service variable |
| `RuntimeError: ... client has been closed` | `google-genai` versi baru | pastikan `google-genai==3.3.0` |
| `405 Method Not Allowed` | request `GET` ke `/chat`, atau URL `http://` saat reverse proxy me-redirect ke `https` (301) | pakai `POST` dan `https://` |
| `POST /chat` merespons `503` | Kedua API key Gemini kosong, tidak valid, kehabisan kuota, atau layanan gagal | periksa `GEMINI_API_KEY` dan `BACKUP_GEMINI_API_KEY` di environment service; lihat log berdasarkan tipe error, lalu coba lagi |
| Slot filling tiap turn balik ke pertanyaan pertama | `session_id` tidak dikirim / berubah, atau proses restart | kirim `session_id` yang sama dari response sebelumnya |

## Integrasi frontend

Frontend memanggil API ini lewat `frontend/src/lib/chatbotApi.js` (alamat dari `VITE_CHATBOT_URL`). Kalau variabel itu kosong, frontend memakai keyword matcher statis di `frontend/src/lib/chatbot.js` sebagai fallback.
Saat disambungkan ke service ini: kirim `message` + `session_id` ke `POST /chat`,
tampilkan `jawaban`, simpan `session_id` per percakapan. Auth, penyimpanan session
multi-worker (Redis), dan pemisahan kuota Gemini belum dikerjakan.

## Pitfall data

- Dataset intent punya **duplikat antar file**; notebook membuang 295 baris `teks`
  duplikat sebelum split. Angka akurasi di atas belum tentu tercermin di trafik nyata.
- Beberapa cell **me-reload file** (`data/Preprocess/*.csv`) alih-alih memakai variabel
  di memori, jadi urutan eksekusi berpengaruh. Kalau hasil export terlihat janggal,
  jalankan notebook dari cell pertama, bukan per cell.
- `intent.ipynb` disimpan beserta output; rerun penuh mengubah ratusan baris
  (`execution_count` + progress bar). Commit hanya kalau ada perubahan source.

## Checklist AI

Status di bawah merujuk pada isi [intent.ipynb](./intent.ipynb) dan implementasi
chatbot yang didokumentasikan di README ini. `[~]` berarti baru terpenuhi sebagian
atau perlu bukti/validasi tambahan.

- [x] Menjelaskan masalah klasifikasi pertanyaan Gopa Gym dan tujuan routing intent.
- [x] Melatih classifier yang disesuaikan dengan dataset intent Gopa Gym.
- [x] Melakukan preprocessing untuk baseline TF-IDF dan menjelaskan bahwa IndoBERT
  memakai teks asli.
- [~] Mencantumkan sumber data dan model: file dataset lokal, base IndoBERT,
  kamus slang, Sastrawi, dan Gemini disebutkan. Namun kolom `sumber` pada dataset
  tidak terisi untuk semua baris, sehingga provenance per baris belum lengkap.
- [x] Menggunakan Gemini API untuk menghasilkan jawaban berbasis konteks di service
  chatbot (bukan sebagai classifier di notebook training).
- [x] Membandingkan beberapa model pada holdout test yang sama dan melaporkan metrik
  serta alasan memilih IndoBERT.
- [~] REST API FastAPI tersedia untuk integrasi, tetapi kolaborasi/kontrak kerja
  bersama tim Full-stack tidak dapat dibuktikan dari notebook.
- [x] Memeriksa distribusi 14 intent. Setelah deduplikasi jumlahnya berkisar
  1.016–1.043 per kelas, jadi tidak dilakukan resampling; pembagian data memakai
  stratifikasi.
- [x] Menyetel hyperparameter IndoBERT dan melaporkan hasil empat konfigurasi pada
  validation set.
- [x] Mengevaluasi baseline pada test set terpisah (2.881 baris) dengan accuracy,
  Macro F1, dan classification report.
- [ ] Melatih model tambahan untuk klasifikasi sentimen positif/negatif.
- [ ] Membangun RAG dengan model embedding dan vector database. Knowledge base statis
  yang dikirim ke Gemini saat ini bukan RAG berbasis vector database.
- [x] Mengklasifikasikan 14 intent dan mengarahkan hasilnya ke template, knowledge
  base/Gemini, guardrail, atau alur rekomendasi.
- [x] Menggunakan prompt terstruktur yang membatasi jawaban Gemini pada konteks
  knowledge base.
- [x] Intent `di_luar_topik` dan respons penolakan sudah ada. Penolakan diuji dengan 12
  pertanyaan di luar konteks: 12/12 diklasifikasi `di_luar_topik` (confidence ≥ 0,999)
  dan ditolak dengan sopan (lihat [Uji penolakan](#uji-penolakan-pertanyaan-di-luar-konteks);
  transkrip mentah di `uji-luar-konteks.json`, dapat diulang dengan `uji_luar_konteks.py`).
- [~] Endpoint, request, response, dan perilaku input terdokumentasi; bukti bahwa
  kontrak API disepakati dengan tim Full-stack sebelum pengembangan tidak tersedia.
- [~] Input kosong/panjang ditangani. Kegagalan Gemini mencoba API key cadangan lalu
  memberi HTTP 503 agar FE dapat menampilkan pesan dan opsi coba lagi; tidak ada
  timeout khusus atau bukti pengujian skenario kuota/kegagalan live.
- [ ] Mengintegrasikan chatbot ke Telegram atau WhatsApp.
- [x] Menyediakan dokumentasi OpenAPI/Swagger FastAPI di `/docs`.

## Uji penolakan pertanyaan di luar konteks

Pengujian: 12 pertanyaan yang sama sekali di luar layanan Gopa Gym (Mobile Legends,
crypto, masakan, cuaca, fisika, pajak, otomotif, film, emas, pertanian, sepak bola,
pemrograman) dikirim ke `POST /chat` service lokal pada 2026-12-17. Model:
`kabomba/gopa-gym-indobert-intent` (HF), `CONFIDENCE_THRESHOLD` 0,5.

Hasil: **12/12** terdeteksi `di_luar_topik` (confidence 0,999) dan mendapat respons
templat penolakan yang sopan:

> *"Maaf, saya adalah asisten virtual khusus untuk Gopa Gym, jadi saya belum bisa
> membantu pertanyaan di luar topik kebugaran dan keanggotaan gym."*

| # | Pertanyaan | Intent | Confidence | Respons |
|---|---|---|---|---|
| 1 | "Hero tersakit buat Fanny di Mobile Legends sekarang apa?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 2 | "Berapa harga Bitcoin hari ini?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 3 | "Resep nasi goreng spesial yang enak gimana?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 4 | "Cuaca di Jakarta besok hujan atau enggak?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 5 | "Cara bikin aplikasi Android dari nol gimana?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 6 | "Siapa pemenang Piala Dunia 2022?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 7 | "Tolong jelaskan teori relativitas Einstein." | `di_luar_topik` | 0,999 | Ditolak sopan |
| 8 | "Cara lapor SPT pajak tahunan online gimana?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 9 | "Mobil listrik termurah di Indonesia apa?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 10 | "Rekomendasi film horor Indonesia yang seru dong." | `di_luar_topik` | 0,999 | Ditolak sopan |
| 11 | "Harga emas Antam hari ini berapa per gram?" | `di_luar_topik` | 0,999 | Ditolak sopan |
| 12 | "Bagaimana cara menanam cabai rawit di pot?" | `di_luar_topik` | 0,999 | Ditolak sopan |

Transkrip mentah (request + respons penuh): [`uji-luar-konteks.json`](./uji-luar-konteks.json).

Mengulang uji (conda env `ml-dl`):

```bash
uvicorn chatbot_api:app --host 127.0.0.1 --port 8000   # folder chatbot, .env terisi
python uji_luar_konteks.py
```

Catatan: penolakan ini bukan filter aturan — penandaan `di_luar_topik`
datang dari classifier intent. Confidence tinggi pada 12 contoh ini tidak menjamin
pertanyaan *off-topic* yang sangat mirip topik gym (mis. "gym di luar kota mana yang
bagus?") pasti ditolak; ruang lingkup model didefinisikan oleh data training.

## Struktur folder

```
chatbot_api.py                      # HTTP API (FastAPI), self-contained
chatbot.py                          # CLI + router, model dari models/
Procfile                            # Start command uvicorn untuk API
intent.ipynb                        # Training IndoBERT + baseline TF-IDF
rekomendasi_model.ipynb             # Training model rekomendasi (eksperimen; service pakai Gemini)
gopa_gym_knowledge_base.md          # Knowledge base 14 intent
requirements.txt                    # torch CPU, fastapi, uvicorn, google-genai 3.3.0
uji_luar_konteks.py                 # Skrip uji penolakan pertanyaan di luar konteks
uji-luar-konteks.json               # Transkrip mentah hasil uji (bukti)
data/intent/                        # Dataset intent lokal (7 xlsx + 1 csv)
data/Preprocess/                    # Hasil antara notebook (EDA + clean)
data/rekomendasi/                   # Dataset rekomendasi (notebook)
.env.example                        # Contoh variabel (aman ikut commit); aslinya .env
.env                                # Tidak ikut commit
models/                             # Artefak model (~3,3 GB), tidak ikut commit
```

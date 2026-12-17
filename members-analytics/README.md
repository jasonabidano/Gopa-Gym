# Members Analytics & ML Service — Panduan Integrasi Frontend

Modul ini mengolah data transaksi keanggotaan (*membership*) Gopa Gym secara otomatis dari database PostgreSQL Supabase menggunakan *Linear Regression* dan *Logistic Regression*, lalu menyimpan hasilnya ke tabel **`public.dashboard_analytics`** (`id = 1`) untuk ditampilkan pada **Dashboard Admin**.

---

## 1. Arsitektur & Cara Pengambilan Data

Frontend **tidak perlu memanggil API Python/Render secara langsung**. Setiap kali terjadi transaksi pembayaran baru di database, *Supabase Database Webhook* otomatis memicu layanan ML untuk menghitung ulang seluruh analitik dan memperbarui satu baris *snapshot* pada tabel **`public.dashboard_analytics`** (`id = 1`).

### Contoh Implementasi Query di Frontend (Supabase JS)

```javascript
import { supabase } from '@/lib/supabase'; // sesuaikan dengan path client Supabase tim

export async function getDashboardAnalytics() {
  const { data, error } = await supabase
    .from('dashboard_analytics')
    .select('payload, updated_at')
    .eq('id', 1)
    .single();

  if (error) {
    console.error('Gagal memuat data dashboard analytics:', error);
    return null;
  }

  return {
    analytics: data.payload, // Objek JSON hasil analitik & prediksi ML
    lastUpdated: data.updated_at, // Waktu pembaruan terakhir
  };
}
```

> **Catatan Supabase RLS:** Pastikan tabel `public.dashboard_analytics` memiliki policy `SELECT` untuk role `authenticated` (admin yang sudah login) agar *query* di atas dapat terbaca oleh Frontend.

---

## 2. Struktur JSON (`payload`)

Seluruh data grafik dan prediksi berada di dalam kolom `payload` dengan struktur berikut (referensi skema lengkap tersedia di `members-analytics/json_contract.json`):

```json
{
  "metadata": {
    "generated_at": "2026-12-16T16:30:00+08:00",
    "sumber_data": "Supabase PostgreSQL (Live)",
    "total_baris_diproses": 418
  },
  "kpi_ringkasan": {
    "total_transaksi_valid": 418,
    "total_member_unik": 157,
    "member_aktif_saat_ini": 59,
    "member_kedaluwarsa": 98,
    "rata_rata_transaksi_bulanan": 55.1
  },
  "tren_bulanan": [
    {
      "bulan": "2026-11",
      "total_transaksi": 63,
      "member_unik": 63,
      "member_baru": 19,
      "member_perpanjang": 44,
      "tingkat_perpanjangan_persen": 69.84
    }
  ],
  "demografi_wilayah": [
    {
      "desa": "Manggis",
      "jumlah_transaksi": 78,
      "jumlah_member_unik": 35
    }
  ],
  "pola_mingguan_bayar": [
    {
      "periode": "Minggu 1 (Tgl 1-7)",
      "jumlah_transaksi": 156
    }
  ],
  "prediksi_bulan_berikutnya": {
    "target_bulan": "2027-01",
    "prediksi_total_member": 62,
    "estimasi_member_perpanjang": 56,
    "estimasi_member_baru": 6,
    "prediksi_tingkat_perpanjangan_persen": 90.3,
    "evaluasi_model": {
      "model_forecast": "Linear Regression (Trend)",
      "mae_forecast": 4.08,
      "rmse_forecast": 4.72,
      "model_renewal": "Logistic Regression (RFM Behavior)",
      "roc_auc_renewal": 0.841,
      "f1_score_renewal": 0.706
    }
  },
  "prioritas_follow_up_member": [
    {
      "nama": "Komang Astawa",
      "alamat": "Sengkidu",
      "total_perpanjang": 8,
      "terakhir_bayar": "2026-12-01",
      "probabilitas_perpanjang_persen": 96.7,
      "segmen": "Loyalist (Peluang Tinggi)"
    }
  ]
}
```

---

## 3. Panduan Pemetaan Komponen UI Dashboard

Gunakan panduan di bawah ini untuk memetakan setiap *field* JSON ke komponen tampilan di halaman Dashboard Admin:

| Bagian UI | Sumber Field JSON | Rekomendasi Visualisasi & Keterangan |
| :--- | :--- | :--- |
| **Status Pembaruan** | `updated_at` / `metadata.generated_at` | Teks kecil di pojok kanan atas: *"Terakhir diperbarui: \[format tanggal & jam\]"*. |
| **4 Kartu KPI Utama** | `kpi_ringkasan` | **Stat Cards:**<br>1. **Member Aktif** (`member_aktif_saat_ini`) — *warna hijau*<br>2. **Member Kedaluwarsa** (`member_kedaluwarsa`) — *warna merah/abu*<br>3. **Total Member Unik** (`total_member_unik`)<br>4. **Rata-rata Transaksi / Bln** (`rata_rata_transaksi_bulanan`) |
| **Card Prediksi Bulan Depan** | `prediksi_bulan_berikutnya` | **Highlight Card** untuk `target_bulan`: tampilkan angka utama `prediksi_total_member` dan `prediksi_tingkat_perpanjangan_persen`%, dilengkapi rincian `estimasi_member_perpanjang` vs `estimasi_member_baru`. *(Opsional: tampilkan `roc_auc_renewal` & `mae_forecast` di tooltip info).* |
| **Grafik Tren Bulanan** | `tren_bulanan[]` | **Stacked Bar Chart / Dual Line Chart** (Sumbu X = `bulan`): bandingkan `member_baru` dan `member_perpanjang`, serta tampilkan `tingkat_perpanjangan_persen`% saat di-*hover*. |
| **Grafik Sebaran Wilayah** | `demografi_wilayah[]` | **Horizontal Bar Chart** (Top 12 desa): Sumbu Y = `desa`, nilai = `jumlah_member_unik` atau `jumlah_transaksi`. |
| **Grafik Pola Mingguan** | `pola_mingguan_bayar[]` | **Bar Chart / Donut Chart**: Sumbu X/Label = `periode` (`Minggu 1` s/d `Minggu 4`), nilai = `jumlah_transaksi`. |
| **Tabel Prioritas Follow-Up** | `prioritas_follow_up_member[]` | **Data Table** (Top 20 member): kolom **Nama** (`nama`), **Desa** (`alamat`), **Riwayat Bayar** (`total_perpanjang`x), **Terakhir Bayar** (`terakhir_bayar`), **Peluang Perpanjang** (`probabilitas_perpanjang_persen`%), dan **Badge Segmen** (`segmen`):<br>• `Loyalist (Peluang Tinggi)` $\rightarrow$ *Badge Hijau*<br>• `Potensial (Perlu Pengingat)` $\rightarrow$ *Badge Kuning/Biru*<br>• `Berisiko Churn (Butuh Promo)` $\rightarrow$ *Badge Merah* |

---

## 4. Penanganan State di Frontend

* **Loading State:** Tampilkan *skeleton loader* selama proses *fetching* ke tabel `dashboard_analytics`.
* **Empty / Error State:** Jika `data` masih `null` (misalnya database baru di-*reset* dan belum ada transaksi), tampilkan pesan informasi *"Data analitik belum tersedia, menunggu transaksi pertama"* agar halaman tidak error.

---

## 5. Daftar File dalam Folder `members-analytics/`

* `app.py` — Layanan FastAPI penerima *webhook* Supabase dan penulis *snapshot* JSON ke PostgreSQL.
* `pipeline.py` — Pipeline *data wrangling*, agregasi KPI/tren/demografi, dan pelatihan model *Linear Regression* & *Logistic Regression*.
* `json_contract.json` — Skema kontrak resmi struktur JSON untuk acuan integrasi Frontend/Backend.
* `evaluate_models.py` & `evaluation_report.json` — Skrip dan hasil pengujian validasi *Walk-Forward* & *Expanding-Window CV*.
* `Dockerfile` & `requirements.txt` — Konfigurasi *deployment* container layanan ML.
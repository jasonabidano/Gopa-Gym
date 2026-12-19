# Integrasi Business Intelligence (BI) & ML Forecast — Gopa Gym

Dokumen ini merangkum perubahan **4 file** untuk menampilkan data **Business Intelligence & ML Forecast** dari baris **`id = 2`** pada tabel Supabase `dashboard_analytics` ke halaman admin Gopa Gym (`Analytics` → tab **Business Intelligence**).

## Arsitektur Singkat (Anti-Overlap)

* **Baris `id = 1`**: Dikelola oleh fitur *Member Analytics* (tidak diubah).

* **Baris `id = 2`**: Dikhususkan untuk payload BI & ML (`ml_forecast`, `daily_forecast`, `business_intelligence.golden_hour`).

* **Endpoint Backend**: `GET /api/v1/analytics/bi`

## Daftar 4 File yang Ditambah / Diubah

| No | Path File | Status | Keterangan | 
| ----- | ----- | ----- | ----- | 
| 1 | `backend/src/routes/analytics.routes.js` | Diubah | Menambahkan route `GET /api/v1/analytics/bi` untuk membaca data baris `id = 2` dari Supabase. | 
| 2 | `frontend/src/lib/api.js` | Diubah | Menambahkan fungsi `bi: () => request('/analytics/bi')` pada objek `api.analytics`. | 
| 3 | `frontend/src/components/BusinessIntelligence.jsx` | Baru | Komponen untuk menampilkan kartu KPI (`Model ML Terbaik`, `Target Bulan Prediksi`, `Total Proyeksi Revenue`), tabel prediksi harian (`daily_forecast`), dan grafik batang jam sibuk (`business_intelligence.golden_hour.by_hour`). | 
| 4 | `frontend/src/pages/admin/Analytics.jsx` | Diubah | Mengimpor dan merender `<BusinessIntelligence />` di dalam `<TabPanel id="bi">`. | 

## Catatan Pengujian Lokal (Verified)

Pengujian dilakukan di `http://localhost:5173/admin/analytics` dengan backend lokal di `http://localhost:3000`:

* **Model ML Terbaik**: `Ridge Regression`

* **Target Bulan Prediksi**: `2027-01`

* **Total Proyeksi Revenue**: `Rp 158.062`

* **Tabel Prediksi Harian**: Menampilkan proyeksi harian (`2027-01-01` s.d. `2027-01-14`) dengan rapi.

* **Grafik Batang Jam Sibuk**: Sudah terhubung ke key `business_intelligence.golden_hour.by_hour`. Saat ini array `by_hour` di payload Supabase masih kosong (`[]`), sehingga UI menampilkan pesan *fallback*. Grafik akan otomatis terisi setelah data histori *check-in* masuk dan workflow BI dijalankan ulang.
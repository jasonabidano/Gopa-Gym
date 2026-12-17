# Kasir dan Rekap Otomatis (desain v0.5)

Status: **acuan sementara**, revisi dari rapat tim 8 Desember 2026. Tabelnya sudah ada di database, endpoint-nya belum.

## Yang Berubah dari v0.4

- **Tidak ada rekap per shift lagi.** Setiap transaksi sudah mencatat siapa yang menginput, jadi pemasukan tiap staf tetap kelihatan tanpa dibagi per shift.
- **Rekap dibuat per hari, per bulan, dan per tahun**, dan bisa diunduh sebagai CSV untuk dibuka di Excel atau Google Sheets. Ini fitur wajib, bukan opsional.
- **Role dashboard cuma `admin`.** Pemilik gym juga memakai akun admin. Role `owner` dihapus dari backend, sama seperti di frontend.
- **Semua admin boleh membatalkan catatan siapa saja**, asal alasannya diisi. Aturan "hanya selama shift yang sama" dihapus.

Keputusan rapat lain yang sudah dipakai di backend: paket Bulanan Rp100.000 untuk 30 hari tanpa refund, perpanjangan dimulai sehari setelah tanggal habis yang lama, status membership dihitung dan tidak disimpan, satu periode satu pembayaran, serta member dan paket dinonaktifkan, tidak dihapus.

## Cara Kerjanya

Setiap uang masuk dicatat saat itu juga, lengkap dengan akun yang mencatatnya:

| Kejadian | Disimpan di |
|---|---|
| Aktivasi atau perpanjangan member | `memberships` + `payments` (`received_by`) |
| Tamu harian bayar di depan | `sales` + `sale_items`, produk Tamu harian |
| Suplemen atau air terjual | `sales` + `sale_items` |
| Stok datang, atau barang di rak dihitung | `stock_movements` (tahap 2) |

Tamu harian dicatat sebagai penjualan produk "Tamu harian" yang tidak punya stok. Jadi admin cukup memakai satu layar kasir untuk tamu harian, air, dan suplemen, dan harga tamu harian diatur di tempat yang sama dengan harga produk lain.

Rekap **dihitung otomatis** dari catatan itu, tidak diketik:

- Rekap harian berisi jumlah tamu harian, member baru dan perpanjangan, produk terjual, total per metode bayar (tunai, transfer, QRIS), dan total per admin yang mencatat.
- Rekap bulanan berisi angka yang sama untuk satu bulan, ditambah satu baris per tanggal.
- Rekap tahunan berisi angka yang sama untuk satu tahun, ditambah satu baris per bulan.
- Tanggal mengikuti WITA. Catatan yang dibatalkan dan pembayaran data lama dari buku tidak ikut dijumlah.

## Siapa yang Mencatat

- Server mengambil pencatat dari token login, bukan dari isi form. Form tidak punya kolom nama atau ID staf, karena kolom seperti itu bisa diisi nama siapa saja.
- Setiap staf punya akun admin sendiri. Kalau satu akun dipakai bersama, total per admin di rekap tidak ada artinya.
- Selama halaman kelola akun belum ada, akun dibuat lewat skrip sekali jalan, dan nama serta password asli tidak disimpan di repo.

## Membatalkan Catatan yang Salah

- Penjualan, aktivasi, dan perpanjangan tidak bisa diedit atau dihapus. Kalau salah, batalkan lalu catat ulang.
- Semua admin boleh membatalkan catatan siapa saja. Alasan wajib diisi, dan server menyimpan siapa yang membatalkan dan kapan.
- Untuk member, hanya periode terakhir yang bisa dibatalkan, dan pembayarannya ikut batal. Periode yang dibatalkan tidak dihitung saat cek status, check-in, dan perpanjangan berikutnya.
- Catatan yang dibatalkan tetap muncul di riwayat dengan tanda batal, tapi tidak ikut dijumlah di rekap.

## Data Lama dari Buku

Member lama boleh dimasukkan dengan `startDate` sebelum hari ini. Uangnya sudah diterima sebelum aplikasi dipakai, jadi tidak boleh masuk rekap hari itu.

- Kalau aktivasi memakai `startDate` sebelum hari ini, pembayarannya ditandai `is_backfill = true` dan `paid_at` diisi tanggal mulai sebagai perkiraan tanggal bayar.
- Rekap tidak menghitung pembayaran `is_backfill`.

## Stok (tahap 2)

- Admin mencatat dua hal: stok datang (`in`) dan hasil hitung barang di rak (`count`).
- Stok sekarang adalah hitungan terakhir, ditambah stok datang sesudahnya, dikurangi jumlah terjual sesudahnya. Penjualan yang dibatalkan tidak dihitung.
- Saat admin mencatat hitungan, server juga menyimpan stok menurut sistem saat itu (`expected_quantity`), lalu laporan stok menampilkan selisihnya. Selisih minus berarti ada barang keluar yang tidak tercatat sebagai penjualan. Selisih plus biasanya berarti ada stok datang yang belum dicatat.
- Penjualan tidak ditolak walaupun stok menurut sistem habis. Barangnya bisa saja ada di rak karena stok datang belum dicatat, dan penjualan yang ditolak malah tidak masuk rekap. Stok yang minus ditandai di laporan stok.
- Hitungan pertama menjadi titik awal, jadi penjualan dari tahap 1 tidak perlu dicatat ulang.
- Produk Tamu harian tidak punya stok.

## Tabel

```mermaid
erDiagram
    USERS ||--o{ SALES : "mencatat"
    USERS ||--o{ MEMBERSHIPS : "mencatat"
    USERS ||--o{ PAYMENTS : "menerima"
    USERS ||--o{ STOCK_MOVEMENTS : "mencatat"
    MEMBERSHIPS ||--o| PAYMENTS : "dibayar lewat"
    SALES ||--|{ SALE_ITEMS : "berisi"
    PRODUCTS ||--o{ SALE_ITEMS : "terjual sebagai"
    PRODUCTS ||--o{ STOCK_MOVEMENTS : "dicatat di"

    PRODUCTS {
        uuid id PK
        varchar name "Tamu harian, Amino, Air mineral"
        product_kind kind "visit atau goods"
        varchar unit "orang, biji, tablet, sachet, botol"
        int price
        boolean is_active
    }
    SALES {
        uuid id PK
        int total
        payment_method method
        timestamptz sold_at "diisi server"
        uuid recorded_by FK
        text note
        timestamptz voided_at "kosong kalau tidak dibatalkan"
        uuid voided_by FK
        text void_reason
    }
    SALE_ITEMS {
        uuid id PK
        uuid sale_id FK
        uuid product_id FK
        int quantity
        int unit_price "harga saat itu"
        int subtotal
    }
    MEMBERSHIPS {
        uuid id PK
        uuid member_id FK
        uuid created_by FK
        timestamptz voided_at
        uuid voided_by FK
        text void_reason
    }
    PAYMENTS {
        uuid id PK
        uuid membership_id FK
        int amount
        payment_method method
        timestamptz paid_at
        uuid received_by FK
        boolean is_backfill "true untuk data lama dari buku"
    }
    STOCK_MOVEMENTS {
        uuid id PK
        uuid product_id FK
        stock_movement_type type "in atau count"
        int quantity "jumlah datang, atau hasil hitung"
        int expected_quantity "khusus count: stok menurut sistem"
        uuid created_by FK
        timestamptz created_at
        text note
    }
```

Untuk `memberships` dan `payments`, yang ditampilkan hanya kolom yang terkait dengan kasir dan rekap.

Aturannya:

- Penjualan dan item-itemnya disimpan dalam satu transaksi database.
- Harga disalin ke setiap item (`unit_price`), jadi kalau harga diubah nanti, rekap yang lama tidak ikut berubah.
- Server mengisi waktu transaksi (`sold_at`, `paid_at`) dan menghitung `subtotal` serta `total` dari harga produk. Form kasir tidak punya kolom tanggal atau nominal.
- Produk tidak dihapus, hanya dinonaktifkan, karena penjualan lama masih menunjuk ke produk itu. Di rapat, suplemen sempat disebut boleh dihapus permanen, tapi itu bisa merusak riwayat dan rekap lama. Kalau di layar tetap mau ada tombol "Hapus", tombol itu cukup menonaktifkan produk.

## Alur di Aplikasi

Semua halaman di bawah dipakai role `admin`.

| Halaman | Isi |
|---|---|
| Kasir | Pilih item (tamu harian, air, suplemen) dan jumlahnya, pilih metode bayar, lalu simpan. Menggantikan form "Transaksi baru" yang sekarang. |
| Membership | Aktivasi atau perpanjangan, pembayarannya tersimpan sekaligus. |
| Riwayat transaksi | Semua uang masuk dalam satu hari, satu per satu, dengan nama pencatat dan tombol Batalkan. |
| Rekap | Pilih hari, bulan, atau tahun, lalu lihat totalnya. Tombol Unduh CSV menyimpan tabelnya untuk Excel atau Google Sheets. |
| Produk dan harga | Tambah produk, ubah harga, nonaktifkan produk. |
| Stok (tahap 2) | Catat stok datang dan hasil hitung, lalu lihat selisihnya. |

CSV dibuat di frontend dengan fungsi `downloadCsv` yang sudah ada, dari data yang sama dengan yang tampil di layar. Jadi backend tidak perlu endpoint khusus untuk unduhan:

- Rekap harian: daftar transaksi hari itu dari `GET /transactions`.
- Rekap bulanan: satu baris per tanggal.
- Rekap tahunan: satu baris per bulan.

## Endpoint (rencana)

Semua endpoint di bawah hanya untuk role `admin`.

| Tahap | Method | Path | Kegunaan |
|---|---|---|---|
| 1 | POST | `/api/v1/sales` | Mencatat penjualan dari kasir, satu atau beberapa item |
| 1 | POST | `/api/v1/sales/:id/void` | Membatalkan penjualan |
| 1 | POST | `/api/v1/memberships/:id/void` | Membatalkan aktivasi atau perpanjangan terakhir |
| 1 | GET | `/api/v1/transactions?date=2026-12-08` | Semua uang masuk dalam satu hari, satu per satu |
| 1 | GET | `/api/v1/products` | Daftar produk. Tambah `?active=true` untuk produk yang masih dijual |
| 1 | POST, PUT, DELETE | `/api/v1/products` | Sama seperti paket: tambah, ubah, atau nonaktifkan produk |
| 1 | GET | `/api/v1/reports/daily?date=2026-12-08` | Rekap satu hari |
| 1 | GET | `/api/v1/reports/monthly?month=2026-12` | Rekap satu bulan, satu baris per tanggal |
| 1 | GET | `/api/v1/reports/yearly?year=2026` | Rekap satu tahun, satu baris per bulan |
| 2 | POST | `/api/v1/stock-movements` | Mencatat stok datang atau hasil hitung |
| 2 | GET | `/api/v1/reports/stock` | Stok sekarang dan selisih hitungan terakhir per produk |

Contoh body `POST /api/v1/sales`:

```json
{
  "items": [
    { "productId": "uuid", "quantity": 2 },
    { "productId": "uuid", "quantity": 1 }
  ],
  "method": "cash",
  "note": ""
}
```

- `quantity` bilangan bulat minimal 1, dan satu produk hanya boleh muncul sekali.
- Produk harus aktif. Harganya diambil dari produk saat itu.
- Kedua endpoint pembatalan menerima body `{ "reason": "Salah pilih produk" }`.

`GET /api/v1/transactions` mengembalikan penjualan dan pembayaran member, dari yang terbaru. Setiap baris berisi jenis (`sale` atau `membership`), waktu, isi transaksi, jumlah uang, metode bayar, pencatat, dan data pembatalan kalau ada.

Contoh `GET /api/v1/reports/daily?date=2026-12-08` (angkanya hanya contoh):

```json
{
  "date": "2026-12-08",
  "summary": {
    "visitors": 6,
    "visitTotal": 60000,
    "newMembers": 1,
    "renewals": 2,
    "membershipTotal": 300000,
    "productTotal": 18000,
    "cash": 330000,
    "transfer": 48000,
    "qris": 0,
    "voidedCount": 1,
    "voidedTotal": 10000,
    "total": 378000,
    "products": [{ "name": "Amino", "quantity": 3, "total": 18000 }],
    "byStaff": [
      { "id": "uuid", "name": "Staf A", "cash": 300000, "total": 300000 },
      { "id": "uuid", "name": "Staf B", "cash": 30000, "total": 78000 }
    ]
  }
}
```

- `total` sama dengan `visitTotal + membershipTotal + productTotal`, dan juga sama dengan `cash + transfer + qris`.
- `voidedCount` dan `voidedTotal` hanya untuk dicek, tidak ikut di `total`.

Rekap bulanan berisi `summary` dengan bentuk yang sama untuk sebulan penuh, ditambah `days`. Isinya satu baris per tanggal, dari tanggal 1 sampai akhir bulan, atau sampai hari ini untuk bulan berjalan. Hari tanpa transaksi tetap muncul dengan angka 0. Setiap baris memakai angka yang sama dengan `summary`, tanpa `products` dan `byStaff`:

```json
{
  "month": "2026-12",
  "summary": {},
  "days": [
    {
      "date": "2026-12-01",
      "visitors": 5,
      "visitTotal": 50000,
      "newMembers": 0,
      "renewals": 1,
      "membershipTotal": 100000,
      "productTotal": 24000,
      "cash": 124000,
      "transfer": 0,
      "qris": 50000,
      "voidedCount": 0,
      "voidedTotal": 0,
      "total": 174000
    }
  ]
}
```

Rekap tahunan sama bentuknya, tapi barisnya ada di `months` dan memakai `month` (`2026-01`) sebagai pengganti `date`. Kalau `date`, `month`, atau `year` tidak dikirim, server memakai hari, bulan, atau tahun ini.

## Yang Berubah di Backend Sekarang

| Sekarang | Nanti |
|---|---|
| `rekap_shift`, `rekap_shift_suplemen` (form manual) | dihapus, rekap dihitung otomatis |
| `produk_suplemen` dan `pengaturan_tarif` | dihapus, diganti `products` yang sudah berisi lima suplemen asli, air mineral, dan tamu harian |
| `POST /api/rekap-shift`, `/api/pengaturan-tarif`, `/api/produk-suplemen` | dihapus, diganti endpoint di atas |
| role `owner` di tabel `users` dan di route lama | dihapus, semua halaman memakai `admin` |
| `POST /memberships` dan check-in menerima `staffId` dari body | pencatat diambil dari login |
| `payments.paid_at` selalu jam input | data lama dari buku memakai tanggal mulai dan ditandai `is_backfill` |
| aktivasi dan perpanjangan belum bisa dibatalkan | `POST /memberships/:id/void` memakai kolom `voided_at`, `voided_by`, dan `void_reason` yang sudah ada |

Tidak ada data asli yang hilang, karena tabel rekap masih kosong. `api-contract.md`, `erd.dbml`, dan `erd.md` sudah memakai desain ini. Tabel, kolom, dan endpoint yang belum dibuat ditandai sebagai rencana.

## Tahapan

- Tahap 1: pencatat dari login, kasir, pembatalan, riwayat transaksi, rekap harian, bulanan, dan tahunan beserta unduhan CSV, produk dan harga, data lama dari buku, serta penghapusan role owner.
- Tahap 2, kalau tahap 1 sudah jalan dan waktunya masih cukup sebelum 20 Desember: stok datang, hitungan stok, dan laporan stok.

## Untuk Data Science

- Penjualan ada di `sales` dan `sale_items`, pembayaran member ada di `payments`. Setiap baris punya waktu (`sold_at`, `paid_at`) dan pencatatnya.
- Saring baris yang dibatalkan: `sales.voided_at`, dan untuk pembayaran member, `memberships.voided_at`. Pembayaran `is_backfill` memakai tanggal mulai sebagai perkiraan tanggal bayar.
- Jam ramai bisa dilihat dari `checkins.checked_in_at` untuk member dan `sales.sold_at` untuk tamu harian. Ini salah satu alasan gym dulu merekap per shift.

## Perlu Diputuskan

1. Daftar staf yang perlu akun admin. Tanyakan ke Bu Ayu.
2. Harga air mineral. Seed masih memakai harga contoh.
3. Apakah Gopa Gym menerima debit. Frontend punya metode Debit, backend belum.
4. Apakah member boleh check-in dua kali sehari. Backend sekarang menolak check-in kedua di hari yang sama, sesuai skenario uji "Pencegahan Check-in Ganda" di Project Plan, padahal di rapat sempat disebut boleh.
5. Suplemen dan stok tidak ada di cakupan use case awal, jadi perlu dicatat sebagai perubahan cakupan di Project Brief.

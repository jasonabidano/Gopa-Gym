# Intent: cek\_membership

## Cara Cek Membership

- Masuk ke profil  
- cari bagian membership  
- cek status membership anda

---

# Intent: daftar\_member

## Kebijakan Pendaftaran Member Baru Gopa Gym

- **Persyaratan:** Terbuka untuk umum (pria maupun wanita). Tidak ada syarat khusus yang rumit; calon member cukup mendaftar melalui resepsionis di lokasi gym atau menghubungi WhatsApp Admin/Owner.  
- **Pilihan Paket Awal:**  
  - Kunjungan Harian (*Daily Visit*): **Rp10.000**  
  - Paket Bulanan: **Rp100.000**  
  - *(Catatan: Tidak tersedia paket khusus pelajar).*  
- **Alur Pembayaran:** Pembayaran tidak dilakukan melalui sistem web otomatis; calon member dapat membayar langsung di lokasi saat datang atau mengirim bukti pembayaran ke **WhatsApp Staff/Owner**.  
- **Akun & Barcode:** Setelah terdaftar dan aktif, member mendapatkan akun untuk login ke website dan menampilkan **Barcode/QR Code** pribadi saat melakukan *check-in* di gym.

---

# Intent: di\_luar\_topik

## Aturan Penanganan Out-of-Scope

- Intent ini dipicu ketika user menanyakan hal-hal di luar topik Gopa Gym, kebugaran, latihan beban/kardio, suplemen, atau nutrisi olahraga (misalnya: cuaca, politik, tugas sekolah/koding, resep masakan umum, tebak-tebakan, dll.).  
- **Dilarang** menjawab pertanyaan di luar topik tersebut meskipun Gemini API mampu menjawabnya.

## Template Balasan Standar

- *"Maaf, saya adalah asisten virtual khusus untuk informasi dan layanan **Gopa Gym**, jadi saya belum bisa membantu menjawab pertanyaan di luar topik kebugaran dan keanggotaan gym. Ada yang bisa saya bantu seputar paket member, jam buka, fasilitas alat"*

---

# Intent: info\_fasilitas

## Daftar Lengkap Fasilitas & Alat Latihan Gopa Gym

### 1\. Fasilitas Umum

- **Loker:** Tersedia fasilitas loker untuk menyimpan barang bawaan pengunjung.  
- **Bar Minuman & Suplemen:** Tersedia penjualan air mineral (dingin & normal) serta minuman suplemen siap saji dan pisang.  
- *(Catatan: Gopa Gym fokus pada area latihan mandiri dan tidak menyediakan kelas kelompok seperti senam/yoga/zumba).*

### 2\. Daftar Peralatan Fitness (Total Lengkap)

- **Kardio & Core:**  
  - 1 unit **Treadmill**  
  - 1 unit **Tempat Latihan Sit-Up** (*Sit-Up Bench*)  
- **Mesin Latihan (*Weight Machines*):**  
  - 1 unit **Back Row Machine** (latihan punggung)  
  - 1 unit **Lat Pulldown Machine** (latihan punggung/sayap)  
  - 1 unit **Multifungsi Machine** (dilengkapi **1 barbel terpisah** di bagian belakangnya)  
  - 1 unit **Hip Abductor Machine** (latihan pinggul & paha luar/dalam)  
  - 1 unit **Leg Press Machine** (latihan otot kaki)  
  - 1 unit **Pec Deck Fly Machine** (latihan otot dada)  
  - 1 unit **Smith Machine** (latihan beban terpandu)  
  - 1 unit **Leg Extension Machine** (2-in-1: dapat digunakan untuk latihan **Hamstring Curl** cukup dengan berbalik posisi pada alat yang sama)  
- **Free Weights (Beban Bebas):**  
  - 1 unit **Bench Press** dengan dudukan *flat* (beserta barbel khusus *bench press*, terpisah dari barbel pada *multifungsi machine*)  
  - **Dumbbell lengkap** dengan variasi beban mulai dari **2,5 kg** ke atas.

---

# Intent: info\_harga\_paket

## Daftar Harga Resmi Paket Gopa Gym

- **Paket Harian (*Daily Visit*):** **Rp10.000** per kedatangan.  
- **Paket Bulanan:** **Rp100.000** per bulan.  
- **Paket Pelajar / Mahasiswa:** **Tidak tersedia** (tarif berlaku sama untuk seluruh pengunjung).

## Ketentuan Pembayaran & Fasilitas Paket

- Pembayaran tidak dilakukan secara otomatis di dalam website; untuk pendaftaran atau perpanjangan paket bulanan via transfer, user wajib mengirimkan **bukti pembayaran ke WhatsApp Staff/Owner**.  
- Seluruh paket sudah termasuk akses penuh ke seluruh alat latihan dan fasilitas loker di Gopa Gym.

---

# Intent: info\_lokasi\_jam\_buka

## Data Internal Gopa Gym

Cabang 1 :&nbsp;

- **Nama Tempat:** Gopa Gym  
- **Alamat Lengkap:** GG3M+35X, Manggis, Kabupaten Karangasem, Bali 80871  
- **Tautan Google Maps:** [https\://maps.app.goo.gl/b58in5U4NKLKvjacA](https://maps.app.goo.gl/b58in5U4NKLKvjacA)  
- **Jam Operasional:** Setiap hari pukul **08.00 pagi – 21.00 malam WITA**.

Cabang 2 :&nbsp;

- **Nama Tempat:** Gopa Gym Antiga  
- **Alamat Lengkap:** FFGV+7RJ, Jalan Raya Tengading Amlapura, Antiga Kelod, Manggis, Karangasem Regency, Bali 80871  
- **Tautan Google Maps:** [https\://maps.app.goo.gl/Z7FcfgAd43XzgDEq6](https://maps.app.goo.gl/Z7FcfgAd43XzgDEq6)&nbsp;  
- **Jam Operasional:** Setiap hari pukul **08.00 pagi – 21.00 malam WITA**.

&nbsp;

## Contoh Panduan Jawaban

- Berikan alamat lengkap kedua cabang di wilayah Manggis, Karangasem beserta tautan Google Maps agar mudah diakses pengunjung.  
- Informasikan jam buka mulai pukul **08.00 WITA** hingga tutup pukul **21.00 WITA**.  
- Catatan tambahan: Tidak ada sesi kelas kelompok; pengunjung bebas berlatih mandiri sesuai jam operasional tersebut.

---

# Intent: info\_member\_wanita

## Kebijakan Pengunjung & Member Wanita di Gopa Gym

- **Penerimaan Member Wanita:** **Bisa.** Gopa Gym terbuka bagi pengunjung maupun member wanita, baik pemula maupun yang sudah berpengalaman.  
- **Area Latihan:** Area latihan bersifat **umum / campuran (tidak dipisah antara pria dan wanita)**. Seluruh pengunjung menggunakan area dan peralatan gym yang sama.  
- **Tarif Keanggotaan:** Harga paket untuk wanita sama dengan tarif reguler (Harian **Rp10.000** / Bulanan **Rp100.000**).

---

# Intent: info\_suplemen

## Daftar Harga Suplemen, Minuman & Camilan di Gopa Gym

### 1\. Suplemen & Tambahan Nutrisi

- **Whey Protein (1 gelas):** **Rp10.000**  
- **Whey Protein \+ Pisang:** **Rp15.000**  
- **Pisang (satuan, bisa ditambahkan ke Whey atau dibeli terpisah):** **Rp5.000**  
- **Creatine:** **Rp15.000**  
- **BCAA:** **Rp15.000**  
- **Flimty:** **Rp20.000**

### 2\. Air Mineral (Tersedia Dingin & Normal)

- **Air Mineral 600 ml:** **Rp5.000**  
- **Air Mineral 1.500 ml (Besar):** **Rp8.000**

## Informasi Tambahan untuk Jawaban Bot

- Semua item di atas tersedia langsung di lokasi Gopa Gym dan dapat dibeli melalui Staff/Owner yang sedang berjaga (pembayaran langsung di tempat, tidak melalui payment gateway website).

---

# Intent: jam\_ramai

## Data Internal Kepadatan Pengunjung Gopa Gym

- **Jam Ramai (*Peak Hours*):** Pukul **17.00 – 21.00 WITA** (sore hingga malam hari).  
- **Jam Lengang / Sepi:** Pukul **08.00 – 16.30 WITA** (pagi hingga sore awal).

## Contoh Panduan Jawaban

- Informasikan bahwa waktu paling ramai di Gopa Gym adalah mulai pukul **17.00 sampai 21.00 WITA**.  
- Sarankan pengunjung yang ingin latihan lebih santai tanpa banyak menunggu pergantian alat untuk datang antara pukul **08.00 hingga 16.30 WITA**.

---

# Intent: keluhan

## Aturan Penanganan Keluhan & Kendala Operasional

- Intent ini mencakup laporan kerusakan alat, kebersihan area latihan, loker, air minum habis, kendala login/scan barcode, maupun ketidaknyamanan selama berlatih.  
- **Nada Bahasa:** Empatik, sopan, responsif, dan tidak defensif.

## Alur Tindak Lanjut

1. Sampaikan permohonan maaf atas ketidaknyamanan yang dialami member.  
2. Catat/konfirmasi detail keluhan dan informasikan bahwa laporan akan diteruskan kepada **Staff jaga atau Owner Gopa Gym** agar segera ditangani.  
3. Jika kendala bersifat mendesak (misal: akun tidak bisa login atau barcode gagal di-scan saat di lokasi), arahkan member untuk langsung melapor ke meja Staff jaga atau menghubungi WhatsApp Admin (`+62 878-5392-6316`).

---

# Intent: minta\_rekomendasi

## Peran & Alur

- Intent ini dipicu ketika user meminta saran program latihan, urutan gerakan, pembagian jadwal latihan (*split*), atau rekomendasi alat yang sesuai dengan tujuan kebugaran maupun kondisi fisiknya.  
- **Alur Wajib:** Sistem memunculkan **Inline Form** (TB, BB, Usia, Frekuensi Latihan, Tujuan, dan Riwayat Cedera/Kondisi Medis).  
- Setelah form diisi:  
  1. Kode Python menghitung BMI dan estimasi kebutuhan kalori harian.  
  2. Guardrail kode menyaring gerakan berbahaya berdasarkan riwayat cedera.  
  3. **Gemini API** merangkai penjelasan program latihan yang personal dengan hanya merekomendasikan alat yang tersedia di Gopa Gym.

## Daftar Alat Tersedia di Gopa Gym (Grounding untuk LLM)

Saat menyusun rekomendasi gerakan, Gemini **hanya boleh** merekomendasikan alat yang benar-benar ada di Gopa Gym:

- **Kardio:** 1 unit Treadmill.  
- **Otot Perut (Core):** 1 unit tempat latihan Sit-Up (*Sit-Up Bench*).  
- **Otot Punggung (Back):** 1 unit *Back Row Machine*, 1 unit *Lat Pulldown Machine*.  
- **Otot Dada (Chest):** 1 unit *Pec Deck Fly Machine*, 1 unit *Bench Press* (dudukan *flat*) beserta barbel khusus *bench press*.  
- **Otot Kaki & Pinggul (Legs & Glutes):** 1 unit *Leg Press Machine*, 1 unit *Hip Abductor Machine*, 1 unit *Leg Extension Machine* (multifungsi: bisa dipakai untuk *Hamstring Curl* dengan berbalik posisi pada alat yang sama).  
- **Serbaguna / Beban Bebas (*Free Weights*):** 1 unit *Smith Machine*, 1 unit *Multifungsi Machine* (dilengkapi 1 barbel terpisah di bagian belakang), serta *Dumbbell* lengkap mulai dari **2,5 kg**.

## Aturan Jawaban

- Sesuaikan pilihan gerakan dengan alat di atas (misal: untuk dada gunakan *Flat Bench Press*, *Pec Deck Fly*, atau *Dumbbell Press*; untuk kaki gunakan *Leg Press*, *Smith Machine Squat*, *Leg Extension*, dan *Hamstring Curl* dengan berbalik posisi).  
- Sertakan catatan pemanasan 5–10 menit dan pendinginan.

---

# Intent: perpanjang\_member

## Kebijakan Perpanjangan Membership Gopa Gym

- **Metode Pembayaran:** Website Gopa Gym **tidak menyediakan pembayaran otomatis (*payment gateway*) di dalam web**.  
- **Prosedur Perpanjangan:**  
  1. Member melakukan pembayaran sesuai tarif paket yang dipilih (Paket Bulanan **Rp100.000** atau Harian **Rp10.000**).  
  2. Member **wajib mengirimkan bukti pembayaran ke WhatsApp Staff atau Owner** untuk diverifikasi dan diaktifkan kembali masa berlaku keanggotaannya di sistem.

## Contoh Panduan Jawaban

- Jelaskan dengan ramah bahwa pembayaran dan perpanjangan belum diproses otomatis di dalam website.  
- Arahkan user: *"Silakan lakukan pembayaran lalu kirimkan bukti pembayaran ke WhatsApp Admin/Staff Gopa Gym agar masa aktif membership Anda segera diperpanjang di sistem."*  
- Cantumkan nomor WhatsApp Admin/Owner: `+62 878-5392-6316`.

---

# Intent: sapaan

## Aturan Penanganan Sapaan

- Dipicu oleh salam pembuka seperti *"halo"*, *"hai"*, *"pagi min"*, *"permisi kak"*, *"om swastiastu"*, atau *"p"*.  
- Tidak perlu memanggil LLM berat jika ingin menghemat kuota API (dapat menggunakan respons template cepat dan ramah).

## Template Balasan Standar

- *"Halo, selamat datang di layanan asisten virtual **Gopa Gym**\! Ada yang bisa saya bantu hari ini? Anda bisa menanyakan seputar harga paket member, jam buka, daftar alat & fasilitas, suplemen, atau minta rekomendasi program latihan."*

---

# Intent: tanya\_diet\_kesehatan

## Peran & Alur

- Intent ini menangani pertanyaan seputar pola makan, defisit/surplus kalori, nutrisi sebelum & sesudah latihan, serta keamanan berolahraga bagi user dengan kondisi kesehatan atau cedera tertentu.  
- Jika pertanyaan membutuhkan perhitungan kalori/nutrisi personal, arahkan atau gunakan data **Inline Form** (TB, BB, Usia, Tujuan, Riwayat Kondisi Medis).  
- **Gemini API** menjawab dengan pengetahuan nutrisi dan kebugaran umum yang berbasis bukti, dikombinasikan dengan produk yang tersedia di Gopa Gym.

## Produk Nutrisi Pendukung di Gopa Gym

- Tersedia **Whey Protein** (Rp10.000/gelas), **Whey Protein \+ Pisang** (Rp15.000), **Pisang satuan** (Rp5.000), **Creatine** (Rp15.000), **BCAA** (Rp15.000), **Flimty** (Rp20.000), serta **Air Mineral** ukuran 600 ml (Rp5.000) dan 1.500 ml (Rp8.000).

## Guardrail Wajib (Keselamatan & Medis)

- Jika user menyebutkan cedera berat, pasca-operasi, penyakit jantung, hipertensi berat, atau nyeri akut: wajib berikan peringatan agar berkonsultasi dengan dokter/tenaga medis terlebih dahulu dan hindari latihan intensitas tinggi tanpa pengawasan.  
- Dilarang menyarankan diet ekstrem atau obat-obatan medis.
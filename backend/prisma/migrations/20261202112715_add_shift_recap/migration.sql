-- CreateTable
CREATE TABLE "pengaturan_tarif" (
    "id" SERIAL NOT NULL,
    "kode_item" VARCHAR(50) NOT NULL,
    "nama_item" VARCHAR(100) NOT NULL,
    "harga_aktif" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pengaturan_tarif_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "produk_suplemen" (
    "id" SERIAL NOT NULL,
    "nama_produk" VARCHAR(100) NOT NULL,
    "harga_satuan" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "produk_suplemen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rekap_shift" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tanggal_shift" DATE NOT NULL,
    "waktu_submit" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "role_petugas" VARCHAR(10) NOT NULL,
    "nama_petugas" VARCHAR(100) NOT NULL,
    "jml_visit_harian" INTEGER NOT NULL,
    "tarif_visit_saat_itu" INTEGER NOT NULL,
    "jml_member_baru" INTEGER NOT NULL,
    "jml_perpanjang_member" INTEGER NOT NULL,
    "jml_air_terjual" INTEGER NOT NULL,
    "harga_air_saat_itu" INTEGER NOT NULL,
    "total_pendapatan_shift" INTEGER NOT NULL,
    "catatan" TEXT,

    CONSTRAINT "rekap_shift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rekap_shift_suplemen" (
    "id" SERIAL NOT NULL,
    "rekap_shift_id" UUID NOT NULL,
    "produk_id" INTEGER NOT NULL,
    "qty_terjual" INTEGER NOT NULL,
    "harga_saat_itu" INTEGER NOT NULL,
    "subtotal" INTEGER NOT NULL,

    CONSTRAINT "rekap_shift_suplemen_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pengaturan_tarif_kode_item_key" ON "pengaturan_tarif"("kode_item");

-- CreateIndex
CREATE INDEX "rekap_shift_tanggal_shift_idx" ON "rekap_shift"("tanggal_shift");

-- AddForeignKey
ALTER TABLE "rekap_shift_suplemen" ADD CONSTRAINT "rekap_shift_suplemen_rekap_shift_id_fkey" FOREIGN KEY ("rekap_shift_id") REFERENCES "rekap_shift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rekap_shift_suplemen" ADD CONSTRAINT "rekap_shift_suplemen_produk_id_fkey" FOREIGN KEY ("produk_id") REFERENCES "produk_suplemen"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- DropForeignKey
ALTER TABLE "rekap_shift_suplemen" DROP CONSTRAINT "rekap_shift_suplemen_produk_id_fkey";

-- DropForeignKey
ALTER TABLE "rekap_shift_suplemen" DROP CONSTRAINT "rekap_shift_suplemen_rekap_shift_id_fkey";

-- DropTable
DROP TABLE "pengaturan_tarif";

-- DropTable
DROP TABLE "produk_suplemen";

-- DropTable
DROP TABLE "rekap_shift";

-- DropTable
DROP TABLE "rekap_shift_suplemen";

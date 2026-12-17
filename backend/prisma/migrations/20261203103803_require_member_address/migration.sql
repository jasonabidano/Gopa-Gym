-- Alamat jadi wajib sesuai SOP Gopa Gym
-- Alamat yang masih kosong diisi '-' dulu biar NOT NULL gak gagal
UPDATE "members" SET "address" = '-' WHERE "address" IS NULL;

-- AlterTable
ALTER TABLE "members" ALTER COLUMN "address" SET NOT NULL;

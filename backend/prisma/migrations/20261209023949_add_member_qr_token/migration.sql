-- AlterTable
ALTER TABLE "members" ADD COLUMN     "qr_token" VARCHAR(8) NOT NULL DEFAULT upper(substr(md5((random())::text), 1, 8));

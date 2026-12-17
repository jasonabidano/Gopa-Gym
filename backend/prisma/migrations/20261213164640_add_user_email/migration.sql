-- AlterTable
ALTER TABLE "users" ADD COLUMN     "email" VARCHAR(255);

-- Admin dari seed langsung dikasih email, biar gak perlu jalanin seed ulang
UPDATE "users" SET "email" = 'admin@example.com' WHERE "username" = 'admin';

ALTER TABLE "users" ALTER COLUMN "email" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

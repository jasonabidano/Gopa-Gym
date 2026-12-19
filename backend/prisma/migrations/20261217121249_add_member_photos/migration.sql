-- CreateTable
CREATE TABLE "member_photos" (
    "member_id" UUID NOT NULL,
    "mime_type" VARCHAR(20) NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "member_photos_pkey" PRIMARY KEY ("member_id")
);

-- AddForeignKey
ALTER TABLE "member_photos" ADD CONSTRAINT "member_photos_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

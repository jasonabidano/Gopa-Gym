-- CreateTable
CREATE TABLE "dashboard_analytics" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "payload" JSONB NOT NULL,

    CONSTRAINT "dashboard_analytics_pkey" PRIMARY KEY ("id")
);

-- Satu baris aja, tim DS tinggal update payload-nya
INSERT INTO "dashboard_analytics" ("id", "payload") VALUES (1, '{}'::jsonb);

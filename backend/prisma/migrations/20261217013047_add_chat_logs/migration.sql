-- CreateTable
CREATE TABLE "chat_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "session_id" VARCHAR(64) NOT NULL,
    "message" TEXT NOT NULL,
    "reply" TEXT NOT NULL,
    "intent" VARCHAR(50) NOT NULL,
    "confidence" REAL NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_logs_pkey" PRIMARY KEY ("id")
);

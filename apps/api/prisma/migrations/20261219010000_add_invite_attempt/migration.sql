-- CreateTable
CREATE TABLE "invite_attempt" (
    "id" UUID NOT NULL,
    "account_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invite_attempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "invite_attempt_account_key_created_at_idx" ON "invite_attempt"("account_key", "created_at");

-- CreateIndex
CREATE INDEX "invite_attempt_created_at_idx" ON "invite_attempt"("created_at");

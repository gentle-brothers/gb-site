-- CreateTable
CREATE TABLE "auth_account_unlink_log" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "provider" "AuthProvider" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_account_unlink_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "auth_account_unlink_log_member_id_created_at_idx" ON "auth_account_unlink_log"("member_id", "created_at");

-- AddForeignKey
ALTER TABLE "auth_account_unlink_log" ADD CONSTRAINT "auth_account_unlink_log_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_account_unlink_log" ADD CONSTRAINT "auth_account_unlink_log_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

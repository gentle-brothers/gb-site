-- CreateTable
CREATE TABLE "member_state_log" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "from_status" "MemberStatus" NOT NULL,
    "to_status" "MemberStatus" NOT NULL,
    "from_member_type" "MemberType" NOT NULL,
    "to_member_type" "MemberType" NOT NULL,
    "changed_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "member_state_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "member_state_log_member_id_created_at_idx" ON "member_state_log"("member_id", "created_at");

-- AddForeignKey
ALTER TABLE "member_state_log" ADD CONSTRAINT "member_state_log_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_state_log" ADD CONSTRAINT "member_state_log_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


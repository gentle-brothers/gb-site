-- CreateEnum
CREATE TYPE "MemberApprovalAction" AS ENUM ('APPROVE', 'MERGE', 'REJECT', 'UNDO');

-- AlterTable
ALTER TABLE "member" DROP COLUMN "generation",
ADD COLUMN     "applied_at" TIMESTAMPTZ(3),
ADD COLUMN     "joined_year" INTEGER,
ADD COLUMN     "merged_into_id" UUID,
ADD COLUMN     "privacy_consented_at" TIMESTAMPTZ(3),
ADD COLUMN     "reject_reason" TEXT,
ADD COLUMN     "rejected_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "part" ADD COLUMN     "is_active" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "legacy_attendance" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "legacy_attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legacy_year_score" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "score" DECIMAL(4,1) NOT NULL,

    CONSTRAINT "legacy_year_score_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member_approval_log" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "action" "MemberApprovalAction" NOT NULL,
    "actor_id" UUID NOT NULL,
    "merged_into_id" UUID,
    "moved_auth_account" JSONB,
    "replaced_auth_account" JSONB,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "member_approval_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "legacy_attendance_member_id_date_key" ON "legacy_attendance"("member_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "legacy_year_score_member_id_year_key" ON "legacy_year_score"("member_id", "year");

-- CreateIndex
CREATE INDEX "member_approval_log_member_id_created_at_idx" ON "member_approval_log"("member_id", "created_at");

-- CreateIndex
CREATE INDEX "member_merged_into_id_idx" ON "member"("merged_into_id");

-- AddForeignKey
ALTER TABLE "member" ADD CONSTRAINT "member_merged_into_id_fkey" FOREIGN KEY ("merged_into_id") REFERENCES "member"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legacy_attendance" ADD CONSTRAINT "legacy_attendance_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legacy_attendance" ADD CONSTRAINT "legacy_attendance_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "member"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legacy_year_score" ADD CONSTRAINT "legacy_year_score_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_approval_log" ADD CONSTRAINT "member_approval_log_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_approval_log" ADD CONSTRAINT "member_approval_log_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_approval_log" ADD CONSTRAINT "member_approval_log_merged_into_id_fkey" FOREIGN KEY ("merged_into_id") REFERENCES "member"("id") ON DELETE SET NULL ON UPDATE CASCADE;


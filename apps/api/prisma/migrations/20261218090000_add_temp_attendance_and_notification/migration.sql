-- CreateEnum
CREATE TYPE "AttendanceRequestReason" AS ENUM ('LOCATION_UNAVAILABLE', 'PERMISSION_DENIED', 'OTHER');

-- CreateEnum
CREATE TYPE "AttendanceRequestDecision" AS ENUM ('APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "NotificationJobType" AS ENUM ('EVENT_CREATED', 'VOTE_REMINDER', 'VOTE_NUDGE', 'ATTENDANCE_START', 'ATTENDANCE_MISSING', 'ATTENDANCE_REQUESTED', 'PROMOTION_SUGGESTED', 'SIGNUP_DECIDED');

-- CreateEnum
CREATE TYPE "NotificationJobStatus" AS ENUM ('PENDING', 'PROCESSING', 'DONE', 'FAILED', 'CANCELED');

-- AlterTable
ALTER TABLE "member" ADD COLUMN     "promotion_deferred_at" TIMESTAMPTZ(3),
ADD COLUMN     "promotion_suggested_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "attendance_request" (
    "id" UUID NOT NULL,
    "attendance_id" UUID NOT NULL,
    "reason" "AttendanceRequestReason" NOT NULL,
    "memo" TEXT,
    "decision" "AttendanceRequestDecision",
    "decided_by_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_log" (
    "id" UUID NOT NULL,
    "attendance_id" UUID NOT NULL,
    "changed_by_id" UUID NOT NULL,
    "from_status" "AttendanceStatus",
    "to_status" "AttendanceStatus" NOT NULL,
    "from_check_in_at" TIMESTAMPTZ(3),
    "to_check_in_at" TIMESTAMPTZ(3),
    "from_check_out_at" TIMESTAMPTZ(3),
    "to_check_out_at" TIMESTAMPTZ(3),
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_subscription" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_job" (
    "id" UUID NOT NULL,
    "type" "NotificationJobType" NOT NULL,
    "run_at" TIMESTAMPTZ(3) NOT NULL,
    "payload" JSONB NOT NULL,
    "dedupe_key" TEXT,
    "event_id" UUID,
    "status" "NotificationJobStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_at" TIMESTAMPTZ(3),
    "finished_at" TIMESTAMPTZ(3),
    "last_error" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_job_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "attendance_request_attendance_id_key" ON "attendance_request"("attendance_id");

-- CreateIndex
CREATE INDEX "attendance_request_decision_created_at_idx" ON "attendance_request"("decision", "created_at");

-- CreateIndex
CREATE INDEX "attendance_log_attendance_id_created_at_idx" ON "attendance_log"("attendance_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "push_subscription_endpoint_key" ON "push_subscription"("endpoint");

-- CreateIndex
CREATE INDEX "push_subscription_member_id_idx" ON "push_subscription"("member_id");

-- CreateIndex
CREATE UNIQUE INDEX "notification_job_dedupe_key_key" ON "notification_job"("dedupe_key");

-- CreateIndex
CREATE INDEX "notification_job_status_run_at_idx" ON "notification_job"("status", "run_at");

-- CreateIndex
CREATE INDEX "notification_job_event_id_idx" ON "notification_job"("event_id");

-- AddForeignKey
ALTER TABLE "attendance_request" ADD CONSTRAINT "attendance_request_attendance_id_fkey" FOREIGN KEY ("attendance_id") REFERENCES "attendance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_request" ADD CONSTRAINT "attendance_request_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "member"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_log" ADD CONSTRAINT "attendance_log_attendance_id_fkey" FOREIGN KEY ("attendance_id") REFERENCES "attendance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_log" ADD CONSTRAINT "attendance_log_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_subscription" ADD CONSTRAINT "push_subscription_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_job" ADD CONSTRAINT "notification_job_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "event"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('REHEARSAL', 'CONCERT', 'MT', 'ETC');

-- CreateEnum
CREATE TYPE "EventTargetScope" AS ENUM ('ALL', 'PARTS');

-- CreateEnum
CREATE TYPE "VoteResponse" AS ENUM ('ATTEND', 'ABSENT', 'UNDECIDED');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'LATE', 'EARLY_LEAVE', 'LATE_AND_EARLY_LEAVE', 'ABSENT', 'PENDING', 'REJECTED');

-- CreateTable
CREATE TABLE "venue" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "radius_m" INTEGER NOT NULL DEFAULT 500,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "venue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_policy" (
    "id" UUID NOT NULL,
    "late_after_min" INTEGER NOT NULL DEFAULT 10,
    "early_leave_before_min" INTEGER NOT NULL DEFAULT 10,
    "promotion_attend_count" INTEGER NOT NULL DEFAULT 3,
    "score_present" DECIMAL(3,1) NOT NULL DEFAULT 1.0,
    "score_late" DECIMAL(3,1) NOT NULL DEFAULT 0.5,
    "score_early_leave" DECIMAL(3,1) NOT NULL DEFAULT 0.5,
    "score_late_and_early" DECIMAL(3,1) NOT NULL DEFAULT 0.5,
    "effective_from" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_policy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "type" "EventType" NOT NULL,
    "target_scope" "EventTargetScope" NOT NULL DEFAULT 'ALL',
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "venue_id" UUID NOT NULL,
    "policy_id" UUID NOT NULL,
    "memo" TEXT,
    "canceled_at" TIMESTAMPTZ(3),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_target_part" (
    "event_id" UUID NOT NULL,
    "part_id" UUID NOT NULL,

    CONSTRAINT "event_target_part_pkey" PRIMARY KEY ("event_id","part_id")
);

-- CreateTable
CREATE TABLE "part_group" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "part_group_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "part_group_part" (
    "group_id" UUID NOT NULL,
    "part_id" UUID NOT NULL,

    CONSTRAINT "part_group_part_pkey" PRIMARY KEY ("group_id","part_id")
);

-- CreateTable
CREATE TABLE "vote" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "response" "VoteResponse" NOT NULL,
    "responded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "check_in_at" TIMESTAMPTZ(3),
    "check_out_at" TIMESTAMPTZ(3),
    "check_in_distance_m" INTEGER,
    "check_out_distance_m" INTEGER,
    "status" "AttendanceStatus" NOT NULL,
    "score" DECIMAL(3,1),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "attendance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "venue_is_active_idx" ON "venue"("is_active");

-- CreateIndex
CREATE INDEX "attendance_policy_effective_from_idx" ON "attendance_policy"("effective_from");

-- CreateIndex
CREATE INDEX "event_starts_at_idx" ON "event"("starts_at");

-- CreateIndex
CREATE INDEX "event_venue_id_idx" ON "event"("venue_id");

-- CreateIndex
CREATE INDEX "event_policy_id_idx" ON "event"("policy_id");

-- CreateIndex
CREATE INDEX "event_target_part_part_id_idx" ON "event_target_part"("part_id");

-- CreateIndex
CREATE UNIQUE INDEX "part_group_name_key" ON "part_group"("name");

-- CreateIndex
CREATE INDEX "part_group_part_part_id_idx" ON "part_group_part"("part_id");

-- CreateIndex
CREATE INDEX "vote_member_id_responded_at_idx" ON "vote"("member_id", "responded_at");

-- CreateIndex
CREATE UNIQUE INDEX "vote_event_id_member_id_key" ON "vote"("event_id", "member_id");

-- CreateIndex
CREATE INDEX "attendance_member_id_created_at_idx" ON "attendance"("member_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_event_id_member_id_key" ON "attendance"("event_id", "member_id");

-- AddForeignKey
ALTER TABLE "event" ADD CONSTRAINT "event_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venue"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event" ADD CONSTRAINT "event_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "attendance_policy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event" ADD CONSTRAINT "event_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_target_part" ADD CONSTRAINT "event_target_part_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_target_part" ADD CONSTRAINT "event_target_part_part_id_fkey" FOREIGN KEY ("part_id") REFERENCES "part"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "part_group_part" ADD CONSTRAINT "part_group_part_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "part_group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "part_group_part" ADD CONSTRAINT "part_group_part_part_id_fkey" FOREIGN KEY ("part_id") REFERENCES "part"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vote" ADD CONSTRAINT "vote_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vote" ADD CONSTRAINT "vote_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "event"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

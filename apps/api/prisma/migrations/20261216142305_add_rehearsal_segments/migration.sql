/*
  Warnings:

  - The primary key for the `event_piece` table will be changed. If it partially fails, the table could be left without primary key constraint.

*/
-- AlterTable
ALTER TABLE "event" ADD COLUMN     "second_run_through" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "second_starts_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "event_piece" DROP CONSTRAINT "event_piece_pkey",
ADD COLUMN     "segment" INTEGER NOT NULL DEFAULT 1,
ADD CONSTRAINT "event_piece_pkey" PRIMARY KEY ("event_id", "piece_id", "segment");

-- CreateTable
CREATE TABLE "event_segment_part" (
    "event_id" UUID NOT NULL,
    "segment" INTEGER NOT NULL,
    "part_id" UUID NOT NULL,

    CONSTRAINT "event_segment_part_pkey" PRIMARY KEY ("event_id","segment","part_id")
);

-- CreateIndex
CREATE INDEX "event_segment_part_part_id_idx" ON "event_segment_part"("part_id");

-- AddForeignKey
ALTER TABLE "event_segment_part" ADD CONSTRAINT "event_segment_part_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_segment_part" ADD CONSTRAINT "event_segment_part_part_id_fkey" FOREIGN KEY ("part_id") REFERENCES "part"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

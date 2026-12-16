-- AlterTable
ALTER TABLE "event" ADD COLUMN     "concert_id" UUID,
ADD COLUMN     "run_through" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "concert" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "concert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "piece" (
    "id" UUID NOT NULL,
    "concert_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "composer" TEXT,
    "sort_order" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "piece_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_piece" (
    "event_id" UUID NOT NULL,
    "piece_id" UUID NOT NULL,

    CONSTRAINT "event_piece_pkey" PRIMARY KEY ("event_id","piece_id")
);

-- CreateIndex
CREATE INDEX "piece_concert_id_sort_order_idx" ON "piece"("concert_id", "sort_order");

-- CreateIndex
CREATE INDEX "event_piece_piece_id_idx" ON "event_piece"("piece_id");

-- CreateIndex
CREATE INDEX "event_concert_id_idx" ON "event"("concert_id");

-- AddForeignKey
ALTER TABLE "event" ADD CONSTRAINT "event_concert_id_fkey" FOREIGN KEY ("concert_id") REFERENCES "concert"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "piece" ADD CONSTRAINT "piece_concert_id_fkey" FOREIGN KEY ("concert_id") REFERENCES "concert"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_piece" ADD CONSTRAINT "event_piece_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_piece" ADD CONSTRAINT "event_piece_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "piece"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 준비 중인 공연은 한 건만
CREATE UNIQUE INDEX "concert_current_key" ON "concert" ("is_current") WHERE "is_current";

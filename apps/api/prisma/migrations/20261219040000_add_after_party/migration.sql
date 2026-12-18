-- AlterEnum
ALTER TYPE "NotificationJobType" ADD VALUE 'AFTER_PARTY_NUDGE';

-- CreateTable
CREATE TABLE "after_party" (
    "event_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "place_name" TEXT,
    "address" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,

    CONSTRAINT "after_party_pkey" PRIMARY KEY ("event_id")
);

-- CreateTable
CREATE TABLE "after_party_response" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "attending" BOOLEAN NOT NULL,
    "responded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "after_party_response_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "after_party_response_event_id_member_id_key" ON "after_party_response"("event_id", "member_id");

-- AddForeignKey
ALTER TABLE "after_party" ADD CONSTRAINT "after_party_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "after_party_response" ADD CONSTRAINT "after_party_response_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "after_party"("event_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "after_party_response" ADD CONSTRAINT "after_party_response_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationJobType" ADD VALUE 'AFTER_PARTY_START';
ALTER TYPE "NotificationJobType" ADD VALUE 'AFTER_PARTY_CHAT_NUDGE';

-- AlterTable
ALTER TABLE "after_party" ADD COLUMN     "chat_url" TEXT;

-- CreateTable
CREATE TABLE "after_party_chat_click" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "clicked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "after_party_chat_click_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "after_party_chat_click_event_id_member_id_key" ON "after_party_chat_click"("event_id", "member_id");

-- AddForeignKey
ALTER TABLE "after_party_chat_click" ADD CONSTRAINT "after_party_chat_click_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "after_party"("event_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "after_party_chat_click" ADD CONSTRAINT "after_party_chat_click_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

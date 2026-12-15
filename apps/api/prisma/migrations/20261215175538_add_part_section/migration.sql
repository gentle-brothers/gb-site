-- CreateEnum
CREATE TYPE "PartSection" AS ENUM ('BRASS', 'WOODWIND', 'STRINGS', 'PERCUSSION_PIANO', 'CONDUCTOR');

-- AlterTable
ALTER TABLE "part" ADD COLUMN     "section" "PartSection";

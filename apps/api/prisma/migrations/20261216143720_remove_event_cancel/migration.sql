-- 일정 취소를 삭제로 바꾼다. 열을 없애면 취소한 일정이 정상 일정으로 되살아나므로 먼저 지운다.
-- 출석 기록이 있는 일정은 남긴다(삭제하지 않는 정책).
DELETE FROM "vote" WHERE "event_id" IN (
  SELECT "id" FROM "event" e WHERE e."canceled_at" IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM "attendance" a WHERE a."event_id" = e."id")
);
DELETE FROM "event" e WHERE e."canceled_at" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "attendance" a WHERE a."event_id" = e."id");

-- AlterTable
ALTER TABLE "event" DROP COLUMN "canceled_at";

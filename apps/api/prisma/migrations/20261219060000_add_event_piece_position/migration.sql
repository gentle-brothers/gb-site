-- 연습곡 순서. 기존 일정은 공연의 곡 순서(1부, 2부)를 그대로 따른다.
ALTER TABLE "event_piece" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;

UPDATE "event_piece" ep
SET "position" = ranked.pos
FROM (
  SELECT ep2."event_id", ep2."piece_id", ep2."segment",
         (ROW_NUMBER() OVER (
           PARTITION BY ep2."event_id", ep2."segment"
           ORDER BY p."half", p."sort_order"
         ) - 1)::INTEGER AS pos
  FROM "event_piece" ep2
  JOIN "piece" p ON p."id" = ep2."piece_id"
) ranked
WHERE ep."event_id" = ranked."event_id"
  AND ep."piece_id" = ranked."piece_id"
  AND ep."segment" = ranked."segment";

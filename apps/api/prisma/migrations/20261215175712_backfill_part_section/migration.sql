-- 시드로 만든 기본 파트에 악기군을 채운다. 운영진이 이미 지정한 값(section이 비어 있지 않은 행)은 건드리지 않는다.
UPDATE "part" SET "section" = 'STRINGS' WHERE "section" IS NULL AND "name" IN ('퍼스트 바이올린', '세컨드 바이올린', '비올라', '첼로', '콘트라베이스');
UPDATE "part" SET "section" = 'WOODWIND' WHERE "section" IS NULL AND "name" IN ('플루트', '오보에', '클라리넷', '바순');
UPDATE "part" SET "section" = 'BRASS' WHERE "section" IS NULL AND "name" IN ('호른', '트럼펫', '트롬본', '튜바');
UPDATE "part" SET "section" = 'PERCUSSION_PIANO' WHERE "section" IS NULL AND "name" IN ('타악기', '타악', '피아노');
UPDATE "part" SET "section" = 'CONDUCTOR' WHERE "section" IS NULL AND "name" = '지휘';

-- AlterTable
ALTER TABLE "part" ADD COLUMN     "abbreviation" TEXT;

-- 이미 있는 악기에는 흔히 쓰는 약어를 채운다. 운영진이 파트 관리에서 고칠 수 있다.
UPDATE "part" SET "abbreviation" = 'Vn1' WHERE "name" = '퍼스트 바이올린';
UPDATE "part" SET "abbreviation" = 'Vn2' WHERE "name" = '세컨드 바이올린';
UPDATE "part" SET "abbreviation" = 'Va' WHERE "name" = '비올라';
UPDATE "part" SET "abbreviation" = 'Vc' WHERE "name" = '첼로';
UPDATE "part" SET "abbreviation" = 'Cb' WHERE "name" = '콘트라베이스';
UPDATE "part" SET "abbreviation" = 'Fl' WHERE "name" = '플루트';
UPDATE "part" SET "abbreviation" = 'Ob' WHERE "name" = '오보에';
UPDATE "part" SET "abbreviation" = 'Cl' WHERE "name" = '클라리넷';
UPDATE "part" SET "abbreviation" = 'Fg' WHERE "name" = '바순';
UPDATE "part" SET "abbreviation" = 'Hn' WHERE "name" = '호른';
UPDATE "part" SET "abbreviation" = 'Tpt' WHERE "name" = '트럼펫';
UPDATE "part" SET "abbreviation" = 'Tbn' WHERE "name" = '트롬본';
UPDATE "part" SET "abbreviation" = 'Tuba' WHERE "name" = '튜바';
UPDATE "part" SET "abbreviation" = 'Perc' WHERE "name" = '타악기';
UPDATE "part" SET "abbreviation" = 'Pf' WHERE "name" = '피아노';
UPDATE "part" SET "abbreviation" = 'Cond' WHERE "name" = '지휘';

-- 가입 신청·승인 흐름 제거 (#82). 승인 이력(member_approval_log)은 남긴다.

-- 보내지 않은 가입 처리 알림은 취소한다.
UPDATE "notification_job" SET "status" = 'CANCELED'
WHERE "type" = 'SIGNUP_DECIDED' AND "status" IN ('PENDING', 'PROCESSING');

-- 남아 있는 승인 대기 단원은 지우지 않고 탈단으로 바꾼다. 로그인 연결과 연락처는 없앤다.
-- (같은 계정으로 다시 로그인하면 초대 코드 화면으로 간다.)
DELETE FROM "refresh_token" WHERE "member_id" IN (SELECT "id" FROM "member" WHERE "status" = 'PENDING');
DELETE FROM "auth_account" WHERE "member_id" IN (SELECT "id" FROM "member" WHERE "status" = 'PENDING');
DELETE FROM "push_subscription" WHERE "member_id" IN (SELECT "id" FROM "member" WHERE "status" = 'PENDING');
UPDATE "member" SET "status" = 'LEFT', "kakao_talk_id" = NULL, "phone_encrypted" = NULL WHERE "status" = 'PENDING';
UPDATE "member_state_log" SET "from_status" = 'LEFT' WHERE "from_status" = 'PENDING';
UPDATE "member_state_log" SET "to_status" = 'LEFT' WHERE "to_status" = 'PENDING';

-- AlterEnum
CREATE TYPE "MemberStatus_new" AS ENUM ('ACTIVE', 'ON_LEAVE', 'LEFT');
ALTER TABLE "member" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "member" ALTER COLUMN "status" TYPE "MemberStatus_new" USING ("status"::text::"MemberStatus_new");
ALTER TABLE "member_state_log" ALTER COLUMN "from_status" TYPE "MemberStatus_new" USING ("from_status"::text::"MemberStatus_new");
ALTER TABLE "member_state_log" ALTER COLUMN "to_status" TYPE "MemberStatus_new" USING ("to_status"::text::"MemberStatus_new");
ALTER TYPE "MemberStatus" RENAME TO "MemberStatus_old";
ALTER TYPE "MemberStatus_new" RENAME TO "MemberStatus";
DROP TYPE "MemberStatus_old";
ALTER TABLE "member" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';

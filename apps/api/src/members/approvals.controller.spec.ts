import {
  approvalListQuerySchema,
  mergeMemberSchema,
  rejectMemberSchema,
} from '@gentle-brothers/shared';
import {
  ALLOW_NEW_MEMBER_KEY,
  ALLOW_PENDING_KEY,
} from '../common/member-access.decorator.js';
import { ROLES_KEY } from '../common/roles.decorator.js';
import { ApprovalsController } from './approvals.controller.js';

describe('ApprovalsController', () => {
  it('운영진 이상만 쓰고 승인 전 신청자와 신입에게는 열지 않는다', () => {
    expect(Reflect.getMetadata(ROLES_KEY, ApprovalsController)).toBe('STAFF');
    expect(Reflect.getMetadata(ALLOW_PENDING_KEY, ApprovalsController)).toBeUndefined();
    expect(Reflect.getMetadata(ALLOW_NEW_MEMBER_KEY, ApprovalsController)).toBeUndefined();
  });

  it('목록 탭의 기본값은 대기이고 모르는 탭은 거절한다', () => {
    expect(approvalListQuerySchema.parse({}).tab).toBe('waiting');
    expect(approvalListQuerySchema.safeParse({ tab: 'all' }).success).toBe(false);
  });

  it('반려는 사유가 필요하고 병합은 교체 병합이 기본 꺼짐이다', () => {
    expect(rejectMemberSchema.safeParse({ reason: '  ' }).success).toBe(false);
    const merge = mergeMemberSchema.parse({ targetMemberId: '0198f3a2-7b1c-7000-8000-0000000000b1' });
    expect(merge.replaceExisting).toBe(false);
  });
});

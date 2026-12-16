import { bulkRegisterSchema } from '@gentle-brothers/shared';
import {
  ALLOW_NEW_MEMBER_KEY,
  ALLOW_PENDING_KEY,
} from '../common/member-access.decorator.js';
import { ROLES_KEY } from '../common/roles.decorator.js';
import { RegistrationController } from './registration.controller.js';

describe('RegistrationController', () => {
  it('운영진 이상만 쓰고 승인 전 신청자와 신입에게는 열지 않는다', () => {
    expect(Reflect.getMetadata(ROLES_KEY, RegistrationController)).toBe('STAFF');
    expect(Reflect.getMetadata(ALLOW_PENDING_KEY, RegistrationController)).toBeUndefined();
    expect(Reflect.getMetadata(ALLOW_NEW_MEMBER_KEY, RegistrationController)).toBeUndefined();
  });

  it('일괄 등록은 행이 하나 이상이어야 하고 dryRun 기본값은 꺼짐이다', () => {
    expect(bulkRegisterSchema.safeParse({ rows: [] }).success).toBe(false);
    expect(bulkRegisterSchema.parse({ rows: [{ name: '홍길동' }] }).dryRun).toBe(false);
  });
});

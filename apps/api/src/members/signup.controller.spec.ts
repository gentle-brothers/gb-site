import { signupRequestSchema } from '@gentle-brothers/shared';
import {
  ALLOW_NEW_MEMBER_KEY,
  ALLOW_PENDING_KEY,
} from '../common/member-access.decorator.js';
import { SignupController } from './signup.controller.js';

const valid = {
  partId: '0198f3a2-7b1c-7000-8000-000000000001',
  name: '홍길동',
  kakaoTalkId: 'gildong_k',
  privacyConsent: true,
};

describe('SignupController', () => {
  it('승인 전 신청자가 부를 수 있고 신입 허용 목록에는 없다', () => {
    expect(Reflect.getMetadata(ALLOW_PENDING_KEY, SignupController)).toBe(true);
    expect(Reflect.getMetadata(ALLOW_NEW_MEMBER_KEY, SignupController)).toBeUndefined();
  });

  describe('신청 검증', () => {
    it('개인정보 동의 없이는 신청할 수 없다', () => {
      expect(signupRequestSchema.safeParse({ ...valid, privacyConsent: false }).success).toBe(false);
      const { privacyConsent: _omit, ...without } = valid;
      expect(signupRequestSchema.safeParse(without).success).toBe(false);
    });

    it('파트, 이름, 카카오톡 ID는 필수다', () => {
      expect(signupRequestSchema.safeParse({ ...valid, partId: '' }).success).toBe(false);
      expect(signupRequestSchema.safeParse({ ...valid, name: '  ' }).success).toBe(false);
      expect(signupRequestSchema.safeParse({ ...valid, kakaoTalkId: '' }).success).toBe(false);
    });

    it('전화번호는 선택이고 하이픈은 지운다', () => {
      expect(signupRequestSchema.safeParse(valid).success).toBe(true);
      const parsed = signupRequestSchema.parse({ ...valid, phone: '010-1234-5678' });
      expect(parsed.phone).toBe('01012345678');
      expect(signupRequestSchema.safeParse({ ...valid, phone: '12ab' }).success).toBe(false);
    });
  });
});

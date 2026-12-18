import { onboardingSchema } from '@gentle-brothers/shared';

const valid = {
  kakaoTalkId: 'gildong_k',
  privacyConsent: true,
};

describe('남은 정보 스키마', () => {
  it('전화번호는 숫자만 남긴다', () => {
    const result = onboardingSchema.parse({ ...valid, phone: '010-1234-5678' });
    expect(result.phone).toBe('01012345678');
  });

  it('전화번호는 선택이고 빈 문자열은 입력하지 않은 것으로 본다', () => {
    expect(onboardingSchema.parse(valid).phone).toBeUndefined();
    expect(onboardingSchema.parse({ ...valid, phone: '' }).phone).toBeUndefined();
  });

  it('개인정보 동의 없이는 가입할 수 없다', () => {
    for (const privacyConsent of [false, undefined]) {
      const result = onboardingSchema.safeParse({ ...valid, privacyConsent });
      expect(result.success).toBe(false);
    }
  });

  it('카카오톡 ID가 비어 있으면 오류 문구를 돌려준다', () => {
    const result = onboardingSchema.safeParse({ kakaoTalkId: ' ', privacyConsent: true });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual(['카카오톡 ID를 입력해 주세요']);
  });

  it('형식이 맞지 않는 전화번호는 거절한다', () => {
    expect(onboardingSchema.safeParse({ ...valid, phone: '12345' }).success).toBe(false);
  });
});

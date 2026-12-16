import {
  mergeMemberSchema,
  rejectMemberSchema,
  signupRequestSchema,
} from '@gentle-brothers/shared';

const PART_ID = '0198f3a2-7b1c-7000-8000-000000000001';
const valid = {
  partId: PART_ID,
  name: ' 홍길동 ',
  kakaoTalkId: 'gildong_k',
  privacyConsent: true,
};

describe('가입 신청 스키마', () => {
  it('이름 앞뒤 공백을 지우고 전화번호는 숫자만 남긴다', () => {
    const result = signupRequestSchema.parse({ ...valid, phone: '010-1234-5678' });
    expect(result.name).toBe('홍길동');
    expect(result.phone).toBe('01012345678');
  });

  it('전화번호는 선택이고 빈 문자열은 입력하지 않은 것으로 본다', () => {
    expect(signupRequestSchema.parse(valid).phone).toBeUndefined();
    expect(signupRequestSchema.parse({ ...valid, phone: '' }).phone).toBeUndefined();
  });

  it('개인정보 동의 없이는 신청할 수 없다', () => {
    for (const privacyConsent of [false, undefined]) {
      const result = signupRequestSchema.safeParse({ ...valid, privacyConsent });
      expect(result.success).toBe(false);
    }
  });

  it('파트, 이름, 카카오톡 ID가 비어 있으면 오류 문구를 돌려준다', () => {
    const result = signupRequestSchema.safeParse({
      partId: 'x',
      name: '  ',
      kakaoTalkId: '',
      privacyConsent: true,
    });
    expect(result.success).toBe(false);
    const messages = result.error?.issues.map((issue) => issue.message);
    expect(messages).toEqual(
      expect.arrayContaining(['파트를 골라 주세요', '이름을 입력해 주세요', '카카오톡 ID를 입력해 주세요']),
    );
  });

  it('형식이 맞지 않는 전화번호는 거절한다', () => {
    expect(signupRequestSchema.safeParse({ ...valid, phone: '12345' }).success).toBe(false);
  });
});

describe('승인 처리 스키마', () => {
  it('병합은 교체 여부를 생략하면 false', () => {
    expect(mergeMemberSchema.parse({ targetMemberId: PART_ID }).replaceExisting).toBe(false);
  });

  it('반려는 사유가 필요하다', () => {
    expect(rejectMemberSchema.safeParse({ reason: '  ' }).success).toBe(false);
    expect(rejectMemberSchema.parse({ reason: ' 명단에 없어요 ' }).reason).toBe('명단에 없어요');
  });
});

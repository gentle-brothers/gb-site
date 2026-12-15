import { z } from 'zod';

/** 가입 신청 처리 종류. UNDO는 승인, 병합, 반려를 되돌린 기록이다. */
export const MemberApprovalAction = {
  APPROVE: 'APPROVE',
  MERGE: 'MERGE',
  REJECT: 'REJECT',
  UNDO: 'UNDO',
} as const;
export type MemberApprovalAction =
  (typeof MemberApprovalAction)[keyof typeof MemberApprovalAction];

export const NAME_MAX_LENGTH = 30;
export const KAKAO_TALK_ID_MAX_LENGTH = 50;
export const REJECT_REASON_MAX_LENGTH = 200;

/** 010-1234-5678, 01012345678 같은 입력을 받아 숫자만 남긴다. 빈 문자열은 입력하지 않은 것으로 본다. */
const phoneSchema = z
  .union([
    z.literal('').transform(() => undefined),
    z
      .string()
      .trim()
      .regex(/^0\d{1,2}-?\d{3,4}-?\d{4}$/, { error: '전화번호 형식이 맞지 않아요' })
      .transform((value) => value.replaceAll('-', '')),
  ])
  .optional();

/** 가입 신청 (AUTH-02) */
export const signupRequestSchema = z.object({
  partId: z.uuid({ error: '파트를 골라 주세요' }),
  name: z
    .string()
    .trim()
    .min(1, { error: '이름을 입력해 주세요' })
    .max(NAME_MAX_LENGTH, { error: `이름은 ${NAME_MAX_LENGTH}자까지 입력할 수 있어요` }),
  kakaoTalkId: z
    .string()
    .trim()
    .min(1, { error: '카카오톡 ID를 입력해 주세요' })
    .max(KAKAO_TALK_ID_MAX_LENGTH, {
      error: `카카오톡 ID는 ${KAKAO_TALK_ID_MAX_LENGTH}자까지 입력할 수 있어요`,
    }),
  phone: phoneSchema,
  privacyConsent: z.literal(true, { error: '동의해야 신청할 수 있어요' }),
});
export type SignupRequest = z.infer<typeof signupRequestSchema>;

/** 신청자 본인에게 보여 주는 내 신청 (AUTH-03). 전화번호 값은 내려주지 않고 입력 여부만 알려준다. */
export interface MySignup {
  /** NOT_APPLIED: 아직 신청 전, WAITING: 승인 대기, REJECTED: 반려됨 */
  state: 'NOT_APPLIED' | 'WAITING' | 'REJECTED';
  name: string;
  partId: string | null;
  partName: string | null;
  kakaoTalkId: string | null;
  hasPhone: boolean;
  appliedAt: string | null;
  rejectReason: string | null;
}

/** 새 신입으로 승인 (ST-01). 입단년도를 생략하면 승인한 해로 채운다. */
export const approveMemberSchema = z.object({
  joinedYear: z.number().int().min(2000).max(2100).optional(),
});
export type ApproveMemberRequest = z.infer<typeof approveMemberSchema>;

/** 기존 단원과 병합 승인 (ST-01). 같은 종류의 로그인 수단이 있으면 replaceExisting을 켜야 교체한다. */
export const mergeMemberSchema = z.object({
  targetMemberId: z.uuid(),
  replaceExisting: z.boolean().default(false),
});
export type MergeMemberRequest = z.infer<typeof mergeMemberSchema>;

/** 반려 (ST-01). 사유는 신청자에게 그대로 보인다. */
export const rejectMemberSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, { error: '사유를 입력해 주세요' })
    .max(REJECT_REASON_MAX_LENGTH, {
      error: `사유는 ${REJECT_REASON_MAX_LENGTH}자까지 입력할 수 있어요`,
    }),
});
export type RejectMemberRequest = z.infer<typeof rejectMemberSchema>;

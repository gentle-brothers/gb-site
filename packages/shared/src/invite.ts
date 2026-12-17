import { z } from 'zod';
import type { MemberType } from './index.js';
import { nameSchema } from './registration.js';
import { signupRequestSchema } from './signup.js';

export const INVITE_CODE_LENGTH = 6;
/** 개별 발급, 재발급한 코드의 유효 시간 */
export const INVITE_TTL_HOURS = 24;
/** 여러 명에게 한 번에 발급한 코드의 유효 일수 */
export const INVITE_BULK_TTL_DAYS = 7;

/** NOT_ISSUED 코드 없음, PENDING 가입 대기(유효한 코드 있음), EXPIRED 만료, JOINED 로그인 수단 연결됨 */
export const InviteStatus = {
  NOT_ISSUED: 'NOT_ISSUED',
  PENDING: 'PENDING',
  EXPIRED: 'EXPIRED',
  JOINED: 'JOINED',
} as const;
export type InviteStatus = (typeof InviteStatus)[keyof typeof InviteStatus];

/** 초대할 새 단원. 이름과 파트만 받고 나머지는 본인이 가입할 때 적는다. */
export const inviteMemberSchema = z.object({
  name: nameSchema,
  partId: z.uuid({ error: '파트를 골라 주세요' }),
  memberType: z.enum(['REGULAR', 'NEW']).default('NEW'),
  /** 같은 이름과 파트의 단원이 있어도 등록한다. */
  allowDuplicate: z.boolean().default(false),
});
export type InviteMemberRequest = z.input<typeof inviteMemberSchema>;

export interface InviteDto {
  code: string;
  expiresAt: string;
}

export interface InviteListItem {
  memberId: string;
  name: string;
  partName: string | null;
  memberType: MemberType;
  status: InviteStatus;
  /** 가입 대기일 때만. 권한이 없으면(restricted) 비운다. */
  code: string | null;
  expiresAt: string | null;
  /** 운영진, 관리자 단원이라 관리자만 코드를 발급하고 볼 수 있다. */
  restricted: boolean;
}

/** 코드를 이만큼 틀리면 INVITE_LOCK_MINUTES 동안 입력할 수 없다. */
export const INVITE_MAX_ATTEMPTS = 5;
export const INVITE_LOCK_MINUTES = 10;

export const redeemInviteSchema = z.object({
  code: z.string().regex(/^\d{6}$/, { error: '6자리 숫자를 입력해 주세요' }),
});
export type RedeemInviteRequest = z.infer<typeof redeemInviteSchema>;

/** 초대받은 단원이 마저 적는 정보. 이름과 파트는 운영진이 등록한 값을 쓴다. */
export const onboardingSchema = signupRequestSchema.pick({ kakaoTalkId: true, phone: true, privacyConsent: true });
export type OnboardingRequest = z.input<typeof onboardingSchema>;

export interface OnboardingInfo {
  name: string;
  partName: string | null;
  kakaoTalkId: string | null;
  /** 운영진이 이미 적어 둔 번호가 있다. 값은 내려주지 않는다. */
  hasPhone: boolean;
}

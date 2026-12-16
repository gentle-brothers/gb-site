import { z } from 'zod';
import type { AuthProvider, MemberStatus, MemberType, Position, Role } from './index.js';
import {
  isFutureMonth,
  joinedMonthSchema,
  joinedYearSchema,
  legacyDatesSchema,
  nameSchema,
  yearScoreSchema,
} from './registration.js';
import { KAKAO_TALK_ID_MAX_LENGTH, phoneSchema } from './signup.js';

export const MEMBER_STATUS_LABEL: Record<MemberStatus, string> = {
  ACTIVE: '활동',
  ON_LEAVE: '휴단',
  LEFT: '탈단',
  PENDING: '승인 대기',
};
export const ROLE_LABEL: Record<Role, string> = {
  MEMBER: '단원',
  STAFF: '운영진',
  ADMIN: '관리자',
};
export const AUTH_PROVIDER_LABEL: Record<AuthProvider, string> = {
  KAKAO: '카카오',
  GOOGLE: '구글',
};

/** 목록에서 상태를 고르지 않았을 때 보여 주는 상태. 탈단과 승인 대기는 필터로 본다. */
export const DEFAULT_LIST_STATUSES: MemberStatus[] = ['ACTIVE', 'ON_LEAVE'];

const STATUS_VALUES = ['PENDING', 'ACTIVE', 'ON_LEAVE', 'LEFT'] as const satisfies readonly MemberStatus[];

/** 단원 목록 (ST-02). status는 쉼표로 여러 개를 보낸다(ACTIVE,ON_LEAVE). 비우면 활동과 휴단. */
export const memberListQuerySchema = z.object({
  q: z.string().trim().max(30).optional(),
  partId: z.uuid().optional(),
  memberType: z.enum(['NEW', 'REGULAR']).optional(),
  status: z
    .string()
    .optional()
    .transform((value, ctx) => {
      if (!value) return DEFAULT_LIST_STATUSES;
      const list = value.split(',').filter(Boolean);
      const bad = list.find((v) => !(STATUS_VALUES as readonly string[]).includes(v));
      if (bad) {
        ctx.addIssue({ code: 'custom', message: '상태 값이 올바르지 않아요' });
        return z.NEVER;
      }
      return [...new Set(list)] as MemberStatus[];
    }),
});
export type MemberListQuery = z.output<typeof memberListQuerySchema>;

export interface MemberListItem {
  id: string;
  name: string;
  partId: string | null;
  partName: string | null;
  memberType: MemberType;
  position: Position;
  isPartLeader: boolean;
  status: MemberStatus;
  joinedYear: number | null;
  joinedMonth: number | null;
  /** 로그인 수단이 하나도 없다(명단에만 있는 단원, 해제된 단원). */
  noLogin: boolean;
}

export interface MemberCounts {
  active: number;
  onLeave: number;
  pending: number;
  left: number;
}

export interface MemberListResponse {
  items: MemberListItem[];
  counts: MemberCounts;
}

export interface MemberAuthAccount {
  id: string;
  provider: AuthProvider;
  linkedAt: string;
}

export interface MemberYearScore {
  year: number;
  score: number;
}

/** 단원 상세. 전화번호는 운영진 이상에게만 복호화해서 준다(이 API가 운영진 전용). */
export interface MemberDetail extends MemberListItem {
  role: Role;
  kakaoTalkId: string | null;
  phone: string | null;
  authAccounts: MemberAuthAccount[];
  /** 앱 도입 전 과거 출석 날짜(YYYY-MM-DD, 오름차순) */
  legacyDates: string[];
  /** 앱 도입 전 연도별 점수(최근 연도 먼저) */
  yearScores: MemberYearScore[];
}

const kakaoUpdate = z
  .string()
  .trim()
  .max(KAKAO_TALK_ID_MAX_LENGTH, { error: `카카오톡 ID는 ${KAKAO_TALK_ID_MAX_LENGTH}자까지 입력할 수 있어요` })
  .transform((v) => (v === '' ? null : v))
  .nullable();

/** 전화번호. 빈 값이나 null이면 지운다. */
const phoneUpdate = z
  .union([z.null(), phoneSchema])
  .transform((v) => (v === null || v === undefined ? null : v));

/**
 * 단원 정보 수정 (ST-02). 보낸 항목만 바꾼다. 앱 권한(role)과 상태는 여기서 바꾸지 않는다(모르는 항목은 거절).
 * attendanceDates, yearScores는 보내면 그 목록으로 통째로 바꾼다.
 */
export const updateMemberSchema = z
  .object({
    name: nameSchema,
    partId: z.uuid({ error: '파트를 골라 주세요' }),
    joinedYear: joinedYearSchema,
    joinedMonth: joinedMonthSchema,
    memberType: z.enum(['NEW', 'REGULAR']),
    position: z.enum(['CONCERTMASTER', 'PRINCIPAL', 'ASSISTANT_PRINCIPAL', 'TUTTI']),
    isPartLeader: z.boolean(),
    kakaoTalkId: kakaoUpdate,
    phone: phoneUpdate,
    attendanceDates: legacyDatesSchema,
    yearScores: z
      .array(yearScoreSchema)
      .max(30)
      .refine((list) => new Set(list.map((s) => s.year)).size === list.length, {
        error: '같은 연도를 두 번 입력할 수 없어요',
      }),
  })
  .partial()
  .strict()
  .refine((v) => (v.joinedYear === undefined) === (v.joinedMonth === undefined), {
    path: ['joinedYear'],
    error: '입단 연도와 월을 함께 보내 주세요',
  })
  .refine((v) => v.joinedYear === undefined || !isFutureMonth(v.joinedYear, v.joinedMonth!), {
    path: ['joinedYear'],
    error: '입단년월이 미래예요',
  });
export type UpdateMemberRequest = z.input<typeof updateMemberSchema>;

/** 상태 변경 (활동, 휴단, 탈단). 승인 대기로는 바꿀 수 없다. */
export const changeMemberStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'ON_LEAVE', 'LEFT']),
});
export type ChangeMemberStatusRequest = z.infer<typeof changeMemberStatusSchema>;


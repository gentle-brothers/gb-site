/**
 * 프론트엔드(web)와 백엔드(api)가 함께 쓰는 공용 타입·상수.
 * enum 대신 `as const` 객체 + 유니온 타입을 사용해 런타임/타입 양쪽에서 쓸 수 있게 한다.
 */

/** 단원 구분 */
export const MemberType = {
  NEW: 'NEW',
  REGULAR: 'REGULAR',
} as const;
export type MemberType = (typeof MemberType)[keyof typeof MemberType];

/** 파트 내 직책 */
export const Position = {
  CONCERTMASTER: 'CONCERTMASTER',
  PRINCIPAL: 'PRINCIPAL',
  ASSISTANT_PRINCIPAL: 'ASSISTANT_PRINCIPAL',
  TUTTI: 'TUTTI',
} as const;
export type Position = (typeof Position)[keyof typeof Position];

/** 권한 */
export const Role = {
  MEMBER: 'MEMBER',
  STAFF: 'STAFF',
  ADMIN: 'ADMIN',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

/** 단원 활동 상태. 단원은 삭제하지 않고 상태만 바꾼다. */
export const MemberStatus = {
  ACTIVE: 'ACTIVE',
  ON_LEAVE: 'ON_LEAVE',
  LEFT: 'LEFT',
} as const;
export type MemberStatus = (typeof MemberStatus)[keyof typeof MemberStatus];

/** 로그인 수단 */
export const AuthProvider = {
  KAKAO: 'KAKAO',
  GOOGLE: 'GOOGLE',
} as const;
export type AuthProvider = (typeof AuthProvider)[keyof typeof AuthProvider];

/** 모임 종류. 신입은 연습(REHEARSAL)만 볼 수 있다. */
export const EventType = {
  REHEARSAL: 'REHEARSAL',
  CONCERT: 'CONCERT',
  MT: 'MT',
  ETC: 'ETC',
} as const;
export type EventType = (typeof EventType)[keyof typeof EventType];

/** 파트 일정으로 만들 수 있는 종류. 공연과 MT는 전체 일정으로만 올린다. */
export const PART_EVENT_TYPES: readonly EventType[] = [EventType.REHEARSAL, EventType.ETC];

/** 일정 대상. PARTS이면 지정한 파트의 단원만 대상이다. */
export const EventTargetScope = {
  ALL: 'ALL',
  PARTS: 'PARTS',
} as const;
export type EventTargetScope = (typeof EventTargetScope)[keyof typeof EventTargetScope];

/** 참석 투표 응답 */
export const VoteResponse = {
  ATTEND: 'ATTEND',
  ABSENT: 'ABSENT',
  UNDECIDED: 'UNDECIDED',
} as const;
export type VoteResponse = (typeof VoteResponse)[keyof typeof VoteResponse];

/** 출석 상태 */
export const AttendanceStatus = {
  PRESENT: 'PRESENT',
  LATE: 'LATE',
  EARLY_LEAVE: 'EARLY_LEAVE',
  LATE_AND_EARLY_LEAVE: 'LATE_AND_EARLY_LEAVE',
  ABSENT: 'ABSENT',
  PENDING: 'PENDING',
  REJECTED: 'REJECTED',
} as const;
export type AttendanceStatus =
  (typeof AttendanceStatus)[keyof typeof AttendanceStatus];

/** 임시 출석 사유 */
export const AttendanceRequestReason = {
  LOCATION_UNAVAILABLE: 'LOCATION_UNAVAILABLE',
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  OTHER: 'OTHER',
} as const;
export type AttendanceRequestReason = (typeof AttendanceRequestReason)[keyof typeof AttendanceRequestReason];

/** 임시 출석 처리 결과. 처리 전에는 값이 없다 */
export const AttendanceRequestDecision = {
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;
export type AttendanceRequestDecision = (typeof AttendanceRequestDecision)[keyof typeof AttendanceRequestDecision];

/** 알림 작업 유형 */
export const NotificationJobType = {
  EVENT_CREATED: 'EVENT_CREATED',
  VOTE_REMINDER: 'VOTE_REMINDER',
  VOTE_NUDGE: 'VOTE_NUDGE',
  ATTENDANCE_START: 'ATTENDANCE_START',
  ATTENDANCE_MISSING: 'ATTENDANCE_MISSING',
  CHECK_OUT_MISSING: 'CHECK_OUT_MISSING',
  ATTENDANCE_REQUESTED: 'ATTENDANCE_REQUESTED',
  PROMOTION_SUGGESTED: 'PROMOTION_SUGGESTED',
  MEMBER_JOINED: 'MEMBER_JOINED',
  AFTER_PARTY_NUDGE: 'AFTER_PARTY_NUDGE',
  AFTER_PARTY_START: 'AFTER_PARTY_START',
  AFTER_PARTY_CHAT_NUDGE: 'AFTER_PARTY_CHAT_NUDGE',
  POST_CREATED: 'POST_CREATED',
  POST_COMMENT: 'POST_COMMENT',
} as const;
export type NotificationJobType = (typeof NotificationJobType)[keyof typeof NotificationJobType];

/** 알림 작업 상태 */
export const NotificationJobStatus = {
  PENDING: 'PENDING',
  PROCESSING: 'PROCESSING',
  DONE: 'DONE',
  FAILED: 'FAILED',
  CANCELED: 'CANCELED',
} as const;
export type NotificationJobStatus = (typeof NotificationJobStatus)[keyof typeof NotificationJobStatus];

export * from './errors.js';
export * from './member-fields.js';
export * from './parts.js';
export * from './hangul-search.js';
export * from './member-records.js';
export * from './avatar.js';
export * from './post-comments.js';
export * from './members.js';
export * from './attendance-policy.js';
export * from './attendance.js';
export * from './venues.js';
export * from './part-groups.js';
export * from './concerts.js';
export * from './events.js';
export * from './votes.js';
export { distanceMeters, type Coordinates } from './geo.js';
export * from './push.js';
export * from './promotion.js';
export * from './invite.js';
export * from './posts.js';

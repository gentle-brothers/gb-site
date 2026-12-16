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
  PENDING: 'PENDING',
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

export * from './errors.js';
export * from './signup.js';
export * from './parts.js';
export * from './hangul-search.js';
export * from './registration.js';
export * from './members.js';

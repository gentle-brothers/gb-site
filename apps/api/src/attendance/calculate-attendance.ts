import { attendanceStatusOf, type AttendanceStatus } from '@gentle-brothers/shared';
import type { Prisma } from '../generated/prisma/client.js';

/** 단원 한 명의 출석 기준 시각. `memberWindow()`의 결과를 그대로 넘긴다. */
export interface AttendanceWindow {
  startsAt: Date | string;
  endsAt: Date | string;
}

export type ScoringPolicy = Pick<
  Prisma.AttendancePolicyGetPayload<object>,
  'lateAfterMin' | 'earlyLeaveBeforeMin' | 'scorePresent' | 'scoreLate' | 'scoreEarlyLeave' | 'scoreLateAndEarly'
>;

export interface AttendanceResult {
  status: AttendanceStatus;
  score: Prisma.Decimal;
}

/** 상태에 정해진 점수. 결석, 대기, 반려는 점수가 없다. */
export const scoreOf = (status: AttendanceStatus, policy: ScoringPolicy) =>
  ({
    PRESENT: policy.scorePresent,
    LATE: policy.scoreLate,
    EARLY_LEAVE: policy.scoreEarlyLeave,
    LATE_AND_EARLY_LEAVE: policy.scoreLateAndEarly,
  })[status as string] ?? null;

/**
 * 입장한 단원의 출석 상태와 점수 (설계서 6장). 판정은 화면과 같이 쓰는 `attendanceStatusOf`를 따른다.
 * 퇴장 전에는 조퇴로 나온다. 점수는 규칙의 Decimal 값을 그대로 돌려준다.
 */
export function calculateAttendance(
  window: AttendanceWindow,
  policy: ScoringPolicy,
  checkInAt: Date,
  checkOutAt: Date | null,
): AttendanceResult {
  const status = attendanceStatusOf(window, policy, checkInAt, checkOutAt);
  return { status, score: scoreOf(status, policy)! };
}

/**
 * 임시 출석을 승인할 때의 상태와 점수. 위치를 확인할 수 없는 단원은 퇴장도 누를 수 없어,
 * 퇴장 기록이 없으면 정상 퇴장으로 보고 신청 시각으로 지각만 판정한다. (2026-12-18 결정)
 */
export const calculateApprovedRequest = (
  window: AttendanceWindow,
  policy: ScoringPolicy,
  checkInAt: Date,
  checkOutAt: Date | null,
) => calculateAttendance(window, policy, checkInAt, checkOutAt ?? new Date(window.endsAt));

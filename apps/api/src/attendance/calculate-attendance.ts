import { AttendanceStatus } from '@gentle-brothers/shared';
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

const MINUTE_MS = 60_000;

/**
 * 입장한 단원의 출석 상태와 점수 (기획서 4.3, 설계서 6장).
 * - 지각: 시작 + 지각 기준을 넘겨 입장 (정각까지는 출석)
 * - 조퇴: 퇴장 기록이 없거나 종료 - 조퇴 기준보다 먼저 퇴장 (정각부터는 출석)
 *
 * 퇴장 전에는 조퇴로 나온다. 결석(입장 없음), 대기, 반려는 점수가 없어 여기서 다루지 않는다.
 * 점수는 규칙의 Decimal 값을 그대로 돌려준다.
 */
export function calculateAttendance(
  window: AttendanceWindow,
  policy: ScoringPolicy,
  checkInAt: Date,
  checkOutAt: Date | null,
): AttendanceResult {
  const lateLimit = new Date(window.startsAt).getTime() + policy.lateAfterMin * MINUTE_MS;
  const earlyLimit = new Date(window.endsAt).getTime() - policy.earlyLeaveBeforeMin * MINUTE_MS;
  const late = checkInAt.getTime() > lateLimit;
  const early = checkOutAt === null || checkOutAt.getTime() < earlyLimit;

  if (late && early) return { status: AttendanceStatus.LATE_AND_EARLY_LEAVE, score: policy.scoreLateAndEarly };
  if (late) return { status: AttendanceStatus.LATE, score: policy.scoreLate };
  if (early) return { status: AttendanceStatus.EARLY_LEAVE, score: policy.scoreEarlyLeave };
  return { status: AttendanceStatus.PRESENT, score: policy.scorePresent };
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

import { z } from 'zod';
import type { AttendanceStatus, EventType, VoteResponse } from './index.js';
import type { VoteRoster } from './votes.js';

/** 입장 버튼은 단원의 기준 시작 몇 분 전부터 열리는지 */
export const CHECK_IN_OPEN_BEFORE_MIN = 30;
/** 퇴장은 일정 종료 몇 분 뒤까지 받는지. 입장은 종료 시각에 마감한다. */
export const CHECK_OUT_CLOSE_AFTER_MIN = 30;

const coordinate = (limit: number) =>
  z
    .number({ error: '위치를 확인할 수 없어요' })
    .min(-limit, { error: '위치를 확인할 수 없어요' })
    .max(limit, { error: '위치를 확인할 수 없어요' });

/** 입장, 퇴장 요청. 좌표는 판정에만 쓰고 저장하지 않는다. */
export const checkLocationSchema = z.object({
  lat: coordinate(90),
  lng: coordinate(180),
  /** 브라우저가 알려 준 오차 반경(m). 지금은 판정에 쓰지 않는다. */
  accuracy: z.number().min(0).optional(),
});
export type CheckLocationInput = z.infer<typeof checkLocationSchema>;

export const ATTENDANCE_REQUEST_REASON_LABEL = {
  LOCATION_UNAVAILABLE: '위치 확인이 안 돼요',
  PERMISSION_DENIED: '위치 권한이 없어요',
  OTHER: '기타',
} as const;
export const ATTENDANCE_REQUEST_MEMO_MAX_LENGTH = 200;

/** 임시 출석 신청. 위치를 확인하지 않는다. */
export const attendanceRequestSchema = z.object({
  reason: z.enum(['LOCATION_UNAVAILABLE', 'PERMISSION_DENIED', 'OTHER'], { error: '사유를 골라 주세요' }),
  memo: z
    .string()
    .trim()
    .max(ATTENDANCE_REQUEST_MEMO_MAX_LENGTH, { error: `메모는 ${ATTENDANCE_REQUEST_MEMO_MAX_LENGTH}자까지 쓸 수 있어요` })
    .optional(),
});
export type AttendanceRequestInput = z.infer<typeof attendanceRequestSchema>;

export interface AttendanceRequestItem {
  id: string;
  member: { name: string; partId: string | null; partName: string; leaderName: string | null };
  event: { id: string; title: string; startsAt: string };
  reason: AttendanceRequestInput['reason'];
  memo: string | null;
  requestedAt: string;
  /** 대기 중이면 승인할 때의 상태, 처리했으면 지금 상태 */
  status: AttendanceStatus;
  /** 본인 신청은 처리할 수 없다. */
  canDecide: boolean;
  decision: 'APPROVED' | 'REJECTED' | null;
  decidedByName: string | null;
  decidedAt: string | null;
}

/** 임시 출석 승인 목록. allParts면 운영진이라 전체 파트다. */
export interface AttendanceRequestListDto {
  allParts: boolean;
  /** 파트장이면 자기 파트 이름, 전체 파트면 null */
  partName: string | null;
  pending: AttendanceRequestItem[];
  decided: AttendanceRequestItem[];
}

/** 입장, 퇴장 결과 */
export interface AttendanceDto {
  eventId: string;
  checkInAt: string;
  checkOutAt: string | null;
  /** 퇴장 전에는 조퇴로 계산되므로, 모임이 끝나기 전 화면에서는 조퇴로 보여 주지 않는다. */
  status: AttendanceStatus;
  score: number | null;
  /** 이번 요청에서 잰 장소까지의 거리(m) */
  distanceM: number;
}

/** 출석 판단에 쓰는 일정 정보 */
export interface AttendanceScope {
  type: EventType;
  targetScope: 'ALL' | 'PARTS';
  /** 연습이 아닌 일정에서 '출석 점수 반영'을 켰는지 */
  countsAttendance: boolean;
}

/**
 * 출석 점수와 출석률에 반영하는 일정인지. 전체 대상(운영진이 만든다)인 연습과, 반영을 켠 다른 일정만 센다.
 * 파트 일정은 세지 않는다. 점수나 출석률을 내는 곳은 모두 이 함수를 쓴다.
 */
export const countsForAttendance = (event: AttendanceScope) =>
  event.targetScope === 'ALL' && (event.type === 'REHEARSAL' || event.countsAttendance);

/** 입장/퇴장을 기록하는 일정인지. 연습(파트 연습 포함)과 반영을 켠 일정이다. */
export const recordsAttendance = (event: AttendanceScope) =>
  event.type === 'REHEARSAL' || countsForAttendance(event);

/** 내 출석 기록 조회. 연도는 한국 시간 기준이고, 없으면 올해다. */
export const myAttendanceQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});
export type MyAttendanceQuery = z.infer<typeof myAttendanceQuerySchema>;

export interface MyAttendanceItem {
  eventId: string;
  title: string;
  type: EventType;
  startsAt: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  status: AttendanceStatus;
  /** 점수와 출석률에 반영하는 모임인지. 파트 일정은 false */
  counted: boolean;
  /** 결석, 대기, 반려, 아직 끝나지 않은 모임, 반영하지 않는 모임은 null */
  score: number | null;
  /** 입장했고 아직 퇴장을 받는 중인 모임. 상태는 확정 전이다. */
  inProgress: boolean;
}

/** 출석률은 attended / total. total은 내가 대상이었던 끝난 전체 일정(승인 대기 제외)이다. */
export interface AttendanceTally {
  score: number;
  attended: number;
  total: number;
}

export interface MyAttendanceDto {
  year: number;
  /** 기록을 볼 수 있는 첫 해 */
  firstYear: number;
  summary: AttendanceTally & {
    counts: Record<'PRESENT' | 'LATE' | 'EARLY_LEAVE' | 'LATE_AND_EARLY_LEAVE' | 'ABSENT', number>;
  };
  /** 최근 달부터 */
  months: (AttendanceTally & { month: number; items: MyAttendanceItem[] })[];
}

/** 모임별 출석 현황 (ST-05). 대상 단원 전원이 들어가고, 입장 기록이 없으면 status는 ABSENT다. */
export interface EventAttendanceDto {
  event: { id: string; title: string; startsAt: string; endsAt: string };
  /** 점수와 출석률에 반영하는 일정인지 */
  scored: boolean;
  /** 파트 담당에게는 자기 파트 명단만 준다. */
  onlyMyPart: boolean;
  parts: VoteRoster['parts'];
  members: {
    id: string;
    name: string;
    partId: string | null;
    response: VoteResponse | null;
    /** 이 단원의 출석 기준 시작. 1부·2부로 나누면 사람마다 다르다. */
    startsAt: string;
    status: AttendanceStatus;
    checkInAt: string | null;
    checkOutAt: string | null;
  }[];
}

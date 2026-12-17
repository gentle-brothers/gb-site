/** API 오류 응답의 `code`. web은 이 값으로 화면을 나눈다. */
export const ApiErrorCode = {
  /** 요청 본문, 쿼리가 스키마 검증에 실패했다. details.issues에 항목별 이유가 있다. */
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  /** 승인 대기(PENDING) 단원이 허용되지 않은 기능을 호출했다. */
  MEMBER_NOT_ACTIVE: 'MEMBER_NOT_ACTIVE',
  /** 탈단(LEFT) 단원이다. */
  MEMBER_LEFT: 'MEMBER_LEFT',
  /** 신입은 쓸 수 없는 기능이다. */
  MEMBER_NOT_REGULAR: 'MEMBER_NOT_REGULAR',
  /** 운영진 이상만 쓸 수 있는 기능이다. */
  ROLE_REQUIRED: 'ROLE_REQUIRED',
  /** 초대 코드가 틀렸거나 만료, 사용됨 */
  INVITE_CODE_INVALID: 'INVITE_CODE_INVALID',
  /** 여러 번 틀려 잠시 입력할 수 없다. */
  INVITE_LOCKED: 'INVITE_LOCKED',
  /** 로그인한 지 오래돼 다시 로그인해야 한다. */
  INVITE_SESSION_EXPIRED: 'INVITE_SESSION_EXPIRED',
  /** 초대 연결 뒤 남은 정보와 동의를 아직 적지 않았다. */
  INFO_REQUIRED: 'INFO_REQUIRED',
  /** 이미 있는 파트 이름이다. */
  PART_NAME_TAKEN: 'PART_NAME_TAKEN',
  /** 단원이 속해 있어(탈단, 승인 대기 포함) 삭제할 수 없는 파트다. details.memberCount에 수가 있다. */
  PART_IN_USE: 'PART_IN_USE',
  /** 순서 변경 요청이 현재 파트 목록과 맞지 않는다. */
  PART_ORDER_MISMATCH: 'PART_ORDER_MISMATCH',
  /** 이미 있는 파트 묶음 이름이다. */
  PART_GROUP_NAME_TAKEN: 'PART_GROUP_NAME_TAKEN',
  /** 순서 변경 요청이 현재 묶음 목록과 맞지 않는다. */
  PART_GROUP_ORDER_MISMATCH: 'PART_GROUP_ORDER_MISMATCH',
  /** 이 일정을 만들거나 고칠 권한이 없다. */
  EVENT_FORBIDDEN: 'EVENT_FORBIDDEN',
  /** 일정 대상이 아닌 단원이 투표, 입장을 요청했다. */
  EVENT_NOT_TARGET: 'EVENT_NOT_TARGET',
  /** 입장, 퇴장할 수 있는 시간이 아니다. details.opensAt, closesAt에 허용 시간이 있다. */
  ATTENDANCE_OUT_OF_WINDOW: 'ATTENDANCE_OUT_OF_WINDOW',
  /** 장소 반경 밖이다. details.distanceM에 거리(m)가 있다. */
  ATTENDANCE_OUT_OF_RANGE: 'ATTENDANCE_OUT_OF_RANGE',
  /** 이미 입장한 일정이다. */
  ALREADY_CHECKED_IN: 'ALREADY_CHECKED_IN',
  /** 입장 기록 없이 퇴장을 요청했다. */
  NOT_CHECKED_IN: 'NOT_CHECKED_IN',
  /** 이미 퇴장한 일정이다. */
  ALREADY_CHECKED_OUT: 'ALREADY_CHECKED_OUT',
  /** 일정이 시작돼 투표가 마감됐다. */
  VOTE_CLOSED: 'VOTE_CLOSED',
  /** 출석 기록이 있어 일정을 삭제할 수 없음 */
  EVENT_HAS_ATTENDANCE: 'EVENT_HAS_ATTENDANCE',
  /** 일정에 쓰인 곡이라 삭제할 수 없음 */
  PIECE_IN_USE: 'PIECE_IN_USE',
  /** 가입 신청은 승인 대기(PENDING) 단원만 낼 수 있다. */
  SIGNUP_NOT_PENDING: 'SIGNUP_NOT_PENDING',
  /** 고른 파트가 없거나 공개되지 않은 파트다. */
  PART_NOT_AVAILABLE: 'PART_NOT_AVAILABLE',
  /** 신청이 이미 처리됐거나 지금 상태에서 할 수 없는 처리다(이미 승인, 이미 반려, 되돌릴 처리가 없음 등). */
  APPROVAL_INVALID_STATE: 'APPROVAL_INVALID_STATE',
  /** 병합하려는 기존 단원에게 같은 종류의 로그인 수단이 이미 있다. 교체 병합을 골라야 한다. */
  AUTH_ACCOUNT_CONFLICT: 'AUTH_ACCOUNT_CONFLICT',
  /** 병합 대상이 없거나 병합할 수 없는 단원이다. */
  MERGE_TARGET_INVALID: 'MERGE_TARGET_INVALID',
  /** 같은 이름과 파트의 단원이 이미 있다. 그래도 등록하려면 allowDuplicate를 켠다. details.duplicates에 기존 단원이 있다. */
  MEMBER_DUPLICATE: 'MEMBER_DUPLICATE',
  /** 일괄 등록이 한 번에 받을 수 있는 행 수를 넘었다. */
  BULK_TOO_MANY_ROWS: 'BULK_TOO_MANY_ROWS',
  /** 파트장이 자기 파트가 아닌 다른 파트의 데이터에 접근했다. */
  PART_SCOPE_FORBIDDEN: 'PART_SCOPE_FORBIDDEN',
  /** 같은 파트에 이미 파트장이 있다. details.leaderName에 이름이 있다. */
  PART_LEADER_TAKEN: 'PART_LEADER_TAKEN',
  /** 지금 상태에서는 할 수 없는 단원 상태 변경이다(승인 대기 단원 등). */
  MEMBER_STATE_INVALID: 'MEMBER_STATE_INVALID',
  /** 승인 뒤 출석, 투표 기록이 있어 되돌릴 수 없다. */
  APPROVAL_NOT_REVERTIBLE: 'APPROVAL_NOT_REVERTIBLE',
  /** 이미 승인하거나 반려한 임시 출석 신청이다. */
  ATTENDANCE_REQUEST_DECIDED: 'ATTENDANCE_REQUEST_DECIDED',
  /** 운영진이 결석으로 처리해 입장할 수 없음 */
  ATTENDANCE_MARKED_ABSENT: 'ATTENDANCE_MARKED_ABSENT',
} as const;
export type ApiErrorCode = (typeof ApiErrorCode)[keyof typeof ApiErrorCode];

/** 오류 응답 본문 */
export interface ApiErrorBody {
  code: ApiErrorCode | (string & {});
  message: string;
  details?: Record<string, unknown>;
}

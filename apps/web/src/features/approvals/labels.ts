import {
  ApiErrorCode,
  MemberApprovalAction,
  type MergeCandidate,
} from '@gentle-brothers/shared'
import { ApiError } from '@/lib/api'

export const providerLabel = (provider: string) =>
  provider === 'KAKAO' ? '카카오' : provider === 'GOOGLE' ? '구글' : provider

export const providersLabel = (providers: string[]) =>
  providers.map(providerLabel).join(', ')

export const memberTypeLabel = (type: string) =>
  type === 'NEW' ? '신입' : '정단원'

export const actionLabel: Record<MemberApprovalAction, string> = {
  APPROVE: '승인',
  MERGE: '병합 승인',
  REJECT: '반려',
  UNDO: '되돌림',
}

/** 010-1234-5678 형태로 보여 준다. 저장은 숫자만 한다. */
export const formatPhone = (digits: string) =>
  digits.replace(/^(02|0\d{2})(\d{3,4})(\d{4})$/, '$1-$2-$3')

export const formatKst = (iso: string) =>
  new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))

export const formatKstLong = (iso: string) =>
  new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))

/** 서버 오류를 운영진에게 보여 줄 문구로 바꾼다. */
export function approvalErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    switch (error.code) {
      case ApiErrorCode.APPROVAL_NOT_REVERTIBLE:
        return '승인 뒤에 출석이나 투표 기록이 있어 되돌릴 수 없어요. 단원 상세에서 직접 고쳐 주세요.'
      case ApiErrorCode.APPROVAL_INVALID_STATE:
        return '이미 다른 운영진이 처리했거나 지금은 할 수 없는 처리예요. 목록을 새로 불러왔어요.'
      case ApiErrorCode.AUTH_ACCOUNT_CONFLICT:
        return '같은 종류의 로그인 수단이 이미 연결돼 있어요. 교체 병합을 선택해 주세요.'
      case ApiErrorCode.MERGE_TARGET_INVALID:
        return '병합할 수 없는 단원이에요. 다른 단원을 골라 주세요.'
    }
    if (error.status === 403) return '운영진만 처리할 수 있어요.'
  }
  return '처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
}

/** 병합 후보 한 줄 설명: 파트 · 신분 · 입단년도 */
export function candidateSummary(candidate: MergeCandidate) {
  const parts = [
    candidate.partName,
    candidate.status === 'ON_LEAVE' ? '휴단' : memberTypeLabel(candidate.memberType),
    candidate.joinedYear ? `${candidate.joinedYear}년 입단` : null,
  ]
  return parts.filter(Boolean).join(' · ')
}

export const candidateLoginLine = (candidate: MergeCandidate) =>
  `${
    candidate.providers.length > 0
      ? `${providersLabel(candidate.providers)} 연결됨`
      : '연결된 로그인 수단 없음'
  } · 과거 출석 ${candidate.legacyAttendanceCount}회`


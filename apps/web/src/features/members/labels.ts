import {
  ApiErrorCode,
  MEMBER_STATUS_LABEL,
  type MemberListItem,
  type MemberStatus,
} from '@gentle-brothers/shared'
import { ApiError } from '@/lib/api'

export const statusLabel = (status: MemberStatus) => MEMBER_STATUS_LABEL[status]

/** 입단 표기. 월이 없으면 연도만. */
export const joinedLabel = (m: Pick<MemberListItem, 'joinedYear' | 'joinedMonth'>) =>
  m.joinedYear ? `${m.joinedYear}년${m.joinedMonth ? ` ${m.joinedMonth}월` : ''} 입단` : '입단 정보 없음'

/** 한 줄 요약에 붙는 작은 표시(신입, 휴단, 로그인 없음 등). */
export function memberTags(m: MemberListItem): string[] {
  return [
    m.memberType === 'NEW' ? '신입' : '',
    m.status !== 'ACTIVE' ? statusLabel(m.status) : '',
    m.noLogin && m.status !== 'LEFT' ? '로그인 없음' : '',
  ].filter(Boolean)
}

export function memberErrorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === ApiErrorCode.PART_LEADER_TAKEN) return '이 파트에는 이미 파트장이 있어요. 기존 파트장을 먼저 바꿔 주세요.'
    if (error.code === ApiErrorCode.MEMBER_STATE_INVALID) return '승인 대기 단원은 가입 승인에서 처리해 주세요.'
    if (error.code === ApiErrorCode.PART_NOT_AVAILABLE) return '없는 파트예요. 화면을 새로 불러와 주세요.'
    if (error.status === 404) return '단원을 찾을 수 없어요. 목록을 새로 불러와 주세요.'
    if (error.status === 403) return '운영진만 할 수 있어요.'
  }
  return '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
}

import { CHECK_OUT_CLOSE_AFTER_MIN, type EventAttendanceDto } from '@gentle-brothers/shared'

export type RosterMember = EventAttendanceDto['members'][number]

export const BUCKETS = [
  { key: 'PRESENT', label: '출석', tone: 'text-status-present' },
  { key: 'LATE', label: '지각', tone: 'text-status-late' },
  { key: 'EARLY_LEAVE', label: '조퇴', tone: 'text-status-early' },
  { key: 'LATE_AND_EARLY_LEAVE', label: '지각·조퇴', tone: 'text-status-early' },
  { key: 'ABSENT', label: '미출석', tone: 'text-muted-foreground' },
] as const
export type Bucket = (typeof BUCKETS)[number]['key']
/** 요약 숫자를 누르거나 '참석 투표하고 미출석'을 눌러 고른 것 */
export type Filter = Bucket | 'MISSED' | null

/**
 * 어느 칸에 셀지. 퇴장을 받는 동안에는 퇴장 전이 조퇴가 아니고(출석 중, 지각),
 * 임시 출석 대기와 반려는 아직 오지 않은 것으로 센다.
 */
export function bucketOf(member: RosterMember, endsAt: string, now: number): Bucket {
  const { status } = member
  if (status === 'PENDING' || status === 'REJECTED') return 'ABSENT'
  if (!member.checkOutAt && now <= Date.parse(endsAt) + CHECK_OUT_CLOSE_AFTER_MIN * 60_000) {
    if (status === 'EARLY_LEAVE') return 'PRESENT'
    if (status === 'LATE_AND_EARLY_LEAVE') return 'LATE'
  }
  return status
}

/** 참석으로 투표했는데 자기 시작 시각이 지나도록 오지 않았다. */
export const isMissed = (member: RosterMember, now: number) =>
  member.response === 'ATTEND' && member.status === 'ABSENT' && now >= Date.parse(member.startsAt)

export const matches = (member: RosterMember, filter: Filter, endsAt: string, now: number) =>
  filter === null || (filter === 'MISSED' ? isMissed(member, now) : bucketOf(member, endsAt, now) === filter)

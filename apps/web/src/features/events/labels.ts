import {
  isAllDay,
  CHECK_OUT_CLOSE_AFTER_MIN,
  type AttendanceStatus,
  type EventDto,
  type EventType,
  type VoteResponse,
} from '@gentle-brothers/shared'

export const EVENT_TYPE_LABEL: Record<EventType, string> = {
  REHEARSAL: '연습',
  CONCERT: '공연',
  MT: 'MT',
  ETC: '기타',
}

export const VOTE_LABEL: Record<VoteResponse, string> = { ATTEND: '참석', ABSENT: '불참', UNDECIDED: '미정' }

export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = {
  PRESENT: '출석',
  LATE: '지각',
  EARLY_LEAVE: '조퇴',
  LATE_AND_EARLY_LEAVE: '지각·조퇴',
  ABSENT: '결석',
  PENDING: '승인 대기',
  REJECTED: '반려',
}

/** 퇴장 전에는 조퇴로 계산되므로, 퇴장을 받는 동안에는 '출석 중', '지각'으로 보여 준다. */
export function attendanceLabel(status: AttendanceStatus, endsAt: string, now = Date.now()) {
  if (now <= Date.parse(endsAt) + CHECK_OUT_CLOSE_AFTER_MIN * 60_000) {
    if (status === 'EARLY_LEAVE') return '출석 중'
    if (status === 'LATE_AND_EARLY_LEAVE') return '지각'
  }
  return ATTENDANCE_LABEL[status]
}

const KST = 'Asia/Seoul'

/** ISO 시각을 한국 시간의 날짜(YYYY-MM-DD)와 시각(HH:mm)으로 */
export function toKstParts(iso: string) {
  const at = new Date(iso)
  return {
    date: new Intl.DateTimeFormat('en-CA', { timeZone: KST }).format(at),
    time: new Intl.DateTimeFormat('en-GB', { timeZone: KST, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at),
  }
}

/** 한국 시간으로 입력한 날짜와 시각을 시간대를 붙인 ISO 문자열로. 비어 있으면 '' */
export const fromKstParts = (date: string, time: string) =>
  date && time ? `${date}T${time}:00+09:00` : ''

/** '1월 12일 (화)' */
export const formatDay = (date: string) =>
  new Intl.DateTimeFormat('ko-KR', { timeZone: KST, month: 'long', day: 'numeric', weekday: 'short' }).format(
    new Date(`${date}T12:00:00+09:00`),
  )

/** 카드에 쓰는 시각. 날짜가 넘어가면 끝나는 날을 붙인다. */
export function formatTimeRange({ startsAt, endsAt }: Pick<EventDto, 'startsAt' | 'endsAt'>) {
  const start = toKstParts(startsAt)
  const end = toKstParts(endsAt)
  const endDay = start.date === end.date ? '' : `${Number(end.date.slice(8))}일`
  if (isAllDay({ startsAt, endsAt })) return endDay ? `종일 ~ ${endDay}` : '종일'
  return `${start.time} ~ ${endDay && `${endDay} `}${end.time}`
}

export function formatEventTime({ startsAt, endsAt }: Pick<EventDto, 'startsAt' | 'endsAt'>) {
  const start = toKstParts(startsAt)
  const end = toKstParts(endsAt)
  const day = formatDay(start.date)
  const sameDay = start.date === end.date
  if (isAllDay({ startsAt, endsAt })) return sameDay ? `${day} 종일` : `${day} ~ ${formatDay(end.date)} 종일`
  // 자정을 넘기는 일정(MT 등)은 끝나는 날짜도 보여 준다.
  const endDay = sameDay ? '' : `${Number(end.date.slice(5, 7))}월 ${Number(end.date.slice(8))}일 `
  return `${day} ${start.time} ~ ${endDay}${end.time}`
}

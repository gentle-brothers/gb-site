import {
  CHECK_IN_OPEN_BEFORE_MIN,
  CHECK_OUT_CLOSE_AFTER_MIN,
  distanceMeters,
  type EventDetailDto,
} from '@gentle-brothers/shared'
import { ATTENDANCE_LABEL, formatDay, toKstParts } from '@/features/events/labels'
import type { LocationState } from './hooks'

const MIN = 60_000
const clock = (at: string | number) => toKstParts(new Date(at).toISOString()).time

/** 내 출석 기준 시각. 1부·2부로 나눈 연습은 서버가 알려 준 값을 쓴다. */
export const myWindow = (event: EventDetailDto) =>
  event.mine?.window ?? { startsAt: event.startsAt, endsAt: event.endsAt }

/**
 * 입장 버튼 자리를 보여 줄지. 대상인 일정이 끝나기 전이고, '참석'에 투표했거나 입장 기록이 있거나
 * 입장할 수 있는 시간이면 보여 준다. 시간이 되기 전에는 누를 수 없는 버튼이다.
 */
export function showsDock(event: EventDetailDto, now: number) {
  if (!event.isTarget) return false
  if (now > Date.parse(event.endsAt) + CHECK_OUT_CLOSE_AFTER_MIN * MIN) return false
  if (event.myVote === 'ATTEND' || event.myRecord) return true
  return now >= Date.parse(myWindow(event).startsAt) - CHECK_IN_OPEN_BEFORE_MIN * MIN
}

/** 지금 위치를 확인해야 하는지. 입장, 퇴장할 수 있는 시간이고 할 일이 남았을 때다. */
export function needsLocation(event: EventDetailDto, now: number) {
  if (event.myRecord?.checkOutAt) return false
  const opensAt = Date.parse(myWindow(event).startsAt) - CHECK_IN_OPEN_BEFORE_MIN * MIN
  const closesAt = Date.parse(event.endsAt) + (event.myRecord?.checkInAt ? CHECK_OUT_CLOSE_AFTER_MIN * MIN : 0)
  return now >= opensAt && now <= closesAt
}

export type Tone = 'muted' | 'good' | 'bad'

export interface DockState {
  /** 버튼 위 한 줄. label은 굵게 앞에 붙인다. */
  label?: string
  note: string
  tone: Tone
  button: string
  /** check-in, check-out은 서버 요청, temp는 임시 출석 안내. 없으면 누를 수 없다. */
  action?: 'check-in' | 'check-out' | 'temp'
  /** 장소 밖으로 나오지만 장소에 있는 단원을 위한 임시 출석 링크 */
  tempLink?: boolean
  /** 위치를 다시 확인할 수 있는 상태 */
  retry?: boolean
  /** 지금 퇴장하면 조퇴일 때, 정상 퇴장이 되는 시각 */
  earlyUntil?: string
}

/** 입장/퇴장 버튼의 상태 (HOME-01, ATT-01). 반경 판정은 서버가 최종 결정하고 여기서는 버튼만 정한다. */
export function dockState(event: EventDetailDto, location: LocationState, now: number): DockState {
  const window = myWindow(event)
  const record = event.myRecord
  const checkedIn = record?.checkInAt ?? null
  const status = event.myAttendance
  const late = status === 'LATE' || status === 'LATE_AND_EARLY_LEAVE'

  if (checkedIn && status === 'REJECTED') {
    return {
      label: ATTENDANCE_LABEL.REJECTED,
      note: `${clock(checkedIn)} 신청 · 운영진에게 말씀해 주세요`,
      tone: 'bad',
      button: '임시 출석 반려됨',
    }
  }

  if (checkedIn && status === 'PENDING') {
    // 승인 대기 중에도 퇴장은 남길 수 있다. 남기지 못해도 승인하면 정상 퇴장으로 본다.
    const inRange =
      location.kind === 'ok' && distanceMeters(event.venue, location.position) <= event.venue.radiusM
    const open = now <= Date.parse(event.endsAt) + CHECK_OUT_CLOSE_AFTER_MIN * MIN
    return {
      label: ATTENDANCE_LABEL.PENDING,
      note: `${clock(checkedIn)} 신청 · ${event.myRequest?.hasLeader ? '파트장에게 알렸어요' : '운영진에게 말씀해 주세요'}`,
      tone: 'muted',
      button: record?.checkOutAt ? '퇴장 완료' : '퇴장하기',
      action: !record?.checkOutAt && open && inRange ? 'check-out' : undefined,
    }
  }

  if (checkedIn && record?.checkOutAt) {
    return {
      label: status ? ATTENDANCE_LABEL[status] : undefined,
      note: `${clock(checkedIn)} ~ ${clock(record.checkOutAt)}`,
      tone: status === 'PRESENT' ? 'good' : 'bad',
      button: '퇴장 완료',
    }
  }

  const opensAt = Date.parse(window.startsAt) - CHECK_IN_OPEN_BEFORE_MIN * MIN
  const closesAt = Date.parse(event.endsAt) + (checkedIn ? CHECK_OUT_CLOSE_AFTER_MIN * MIN : 0)
  const earlyAt = Date.parse(window.endsAt) - event.rules.earlyLeaveBeforeMin * MIN

  // 퇴장 없이 승인됐거나 운영진이 확정한 출석은 조퇴가 아니다. 위치로 입장하고 퇴장하지 않은 기록은 조퇴로 저장돼 있다.
  if (checkedIn && now > closesAt && (status === 'PRESENT' || status === 'LATE')) {
    return {
      label: ATTENDANCE_LABEL[status],
      note: `${clock(checkedIn)} 입장 · 출석이 확정됐어요`,
      tone: status === 'PRESENT' ? 'good' : 'bad',
      button: '출석 완료',
    }
  }

  if (checkedIn && now > closesAt) {
    return { note: `${clock(checkedIn)} 입장 · 퇴장 기록이 없어 조퇴예요`, tone: 'bad', button: '퇴장 시간이 지났어요' }
  }

  const button = checkedIn ? '퇴장하기' : '입장하기'
  if (!checkedIn && now < opensAt) {
    const at = toKstParts(new Date(opensAt).toISOString())
    const day = at.date === toKstParts(new Date(now).toISOString()).date ? '' : `${formatDay(at.date)} `
    return { note: `${day}${at.time}부터 입장할 수 있어요`, tone: 'muted', button }
  }
  if (!checkedIn && now > closesAt) return { note: '모임이 끝났어요', tone: 'muted', button }

  if (location.kind === 'locating') return { note: '위치를 확인하고 있어요', tone: 'muted', button }
  if (location.kind === 'unavailable') {
    const note = '위치를 확인할 수 없어요. 위치 권한을 확인해 주세요'
    // 임시 출석은 입장 대신이다. 퇴장은 다시 확인하게 한다.
    return checkedIn
      ? { note, tone: 'bad', button, retry: true }
      : { note, tone: 'bad', button: '사유 남기고 임시 출석', action: 'temp', retry: true }
  }

  const distance = Math.round(distanceMeters(event.venue, location.position))
  if (distance > event.venue.radiusM) {
    return {
      note: `모임 장소에서 ${distance.toLocaleString('ko-KR')}m 떨어져 있어요`,
      tone: 'muted',
      button,
      retry: true,
      tempLink: !checkedIn,
    }
  }
  if (!checkedIn) return { note: `장소에 도착했어요 · ${distance}m`, tone: 'muted', button, action: 'check-in' }

  const early = now < earlyAt
  return {
    label: late ? '지각' : '출석 중',
    note: late
      ? `${clock(checkedIn)} 입장 · ${clock(earlyAt)} 이후에 퇴장해 주세요`
      : `${clock(checkedIn)} 입장 · ${clock(earlyAt)}부터 퇴장하면 출석`,
    tone: late ? 'bad' : 'good',
    button,
    action: 'check-out',
    earlyUntil: early ? clock(earlyAt) : undefined,
  }
}

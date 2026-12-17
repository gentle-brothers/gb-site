import { CHECK_IN_OPEN_BEFORE_MIN, CHECK_OUT_CLOSE_AFTER_MIN, type EventListItem, type EventType } from '@gentle-brothers/shared'
import { toKstParts } from '@/features/events/labels'

/** '이 연습에', '오늘 공연'처럼 부르는 말 */
export const EVENT_NOUN: Record<EventType, string> = { REHEARSAL: '연습', CONCERT: '공연', MT: 'MT', ETC: '모임' }

const kstDate = (at: number) => toKstParts(new Date(at).toISOString()).date

/**
 * 홈에 나눠 담는다. events는 시작이 가까운 순이다.
 * - hero: 오늘(또는 진행 중인) 모임. 없으면 다음 연습, 연습이 없으면 다음 모임.
 * - rehearsals, others: 아직 시작하지 않은 나머지 연습과 그 밖의 모임.
 */
export function pickHome(events: EventListItem[], now: number) {
  const mine = events.filter((e) => e.isTarget)
  const today = kstDate(now)
  // 끝난 모임은 퇴장을 받는 동안, 내 출석 기록이 있을 때만 남긴다.
  const current = mine.find((e) => {
    const endsAt = Date.parse(e.endsAt)
    const alive = endsAt > now || (endsAt + CHECK_OUT_CLOSE_AFTER_MIN * 60_000 >= now && e.myAttendance !== null)
    // 자정 직후에 시작하는 모임은 전날이어도 입장을 받기 시작하면 담는다.
    const opensAt = Date.parse(e.startsAt) - CHECK_IN_OPEN_BEFORE_MIN * 60_000
    return alive && (opensAt <= now || kstDate(Date.parse(e.startsAt)) === today)
  })
  const upcoming = mine.filter((e) => e !== current && Date.parse(e.startsAt) > now)
  const hero = current ?? upcoming.find((e) => e.type === 'REHEARSAL') ?? upcoming[0]
  const rest = upcoming.filter((e) => e !== hero)
  return {
    hero,
    isToday: hero !== undefined && hero === current,
    rehearsals: rest.filter((e) => e.type === 'REHEARSAL'),
    others: rest.filter((e) => e.type !== 'REHEARSAL'),
  }
}

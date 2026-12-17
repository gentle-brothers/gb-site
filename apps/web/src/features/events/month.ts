import type { EventListItem } from '@gentle-brothers/shared'
import { toKstParts } from './labels'

/** 일정 목록에서 보던 달과 탭을 저장하는 sessionStorage 키 */
export const SCHEDULE_SEARCH_KEY = 'gb-schedule-search'

const pad = (n: number) => String(n).padStart(2, '0')

/** 한국 시간 기준 오늘 'YYYY-MM-DD' */
export const todayKst = () => toKstParts(new Date().toISOString()).date

/** 'YYYY-MM'에서 delta달 옮긴 달 */
export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number)
  const at = new Date(Date.UTC(y!, m! - 1 + delta, 1))
  return `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}`
}

/** 그 달의 조회 기간 (한국 시간 1일 0시부터 다음 달 1일 0시까지) */
export const monthRange = (month: string) => ({
  from: `${month}-01T00:00:00+09:00`,
  to: `${shiftMonth(month, 1)}-01T00:00:00+09:00`,
})

/** 일요일부터 시작하는 달력 칸. 1일 앞과 말일 뒤의 빈 칸은 null */
export function monthCells(month: string): (string | null)[] {
  const [y, m] = month.split('-').map(Number)
  const first = new Date(Date.UTC(y!, m! - 1, 1)).getUTCDay()
  const days = new Date(Date.UTC(y!, m!, 0)).getUTCDate()
  return Array.from({ length: Math.ceil((first + days) / 7) * 7 }, (_, i) => {
    const day = i - first + 1
    return day >= 1 && day <= days ? `${month}-${pad(day)}` : null
  })
}

/** 그 날짜에 걸친 일정. 여러 날에 걸친 일정은 날마다 나온다. */
export const eventsOn = (events: EventListItem[], date: string) =>
  events.filter(
    (e) => toKstParts(e.startsAt).date <= date && date <= toKstParts(e.endsAt).date,
  )

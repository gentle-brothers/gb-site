import { fromKstParts, toKstParts } from '@/features/events/labels'

const DAY = 24 * 3600_000

/**
 * 'HH:mm'을 시각으로. 그대로면 저장된 값(초 포함)을 쓰고, 바꿨으면 모임 시간에 가장 가까운 날짜로 잡는다.
 * 자정을 넘기는 모임에서 '00:30'은 다음 날이다.
 */
export function toInstant(time: string, window: { startsAt: string; endsAt: string }, original: string | null) {
  if (!time) return null
  if (original && toKstParts(original).time === time) return original
  const middle = (Date.parse(window.startsAt) + Date.parse(window.endsAt)) / 2
  const base = Date.parse(fromKstParts(toKstParts(window.startsAt).date, time))
  const best = [base - DAY, base, base + DAY].sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0]!
  return new Date(best).toISOString()
}

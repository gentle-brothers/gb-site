import { ALL_DAY_TIME, isAllDay, type EventDto, type EventInput, type EventSplit } from '@gentle-brothers/shared'
import { fromKstParts, toKstParts } from './labels'

export interface Music {
  runThrough: boolean
  pieceIds: string[]
}

export interface Segment extends Music {
  /** 일부 파트만 참석한다. 아니면 대상 전체 */
  some: boolean
  partIds: string[]
}

/** 화면에서 다루는 시간과 연습 구성. 일괄 등록은 날짜마다 따로 가질 수 있다. */
export interface Schedule {
  startTime: string
  endTime: string
  /** 종료일이 시작일보다 며칠 뒤인지 */
  endDays: number
  /** 종일. 시각 입력은 값만 남겨 두고 쓰지 않는다. */
  allDay: boolean
  /** 나누지 않은 연습의 곡 */
  music: Music
  split: boolean
  secondStart: string
  first: Segment
  second: Segment
}

const segment = (): Segment => ({ some: false, partIds: [], runThrough: true, pieceIds: [] })

export const emptySchedule = (startTime = '14:00', endTime = '18:00'): Schedule => ({
  startTime,
  endTime,
  endDays: 0,
  allDay: false,
  music: { runThrough: true, pieceIds: [] },
  split: false,
  secondStart: '',
  first: segment(),
  second: segment(),
})

const DAY_MS = 24 * 3600_000

/** 'YYYY-MM-DD'에 days일을 더한다. */
export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)

/** 저장된 일정에서. keepPieces가 false면(다른 공연) 곡은 런쓰루로 되돌린다. */
export function scheduleFrom(event: EventDto, keepPieces: boolean): Schedule {
  const start = toKstParts(event.startsAt)
  const end = toKstParts(event.endsAt)
  const allDay = isAllDay(event)
  // 종일 일정은 체크를 풀었을 때 쓸 기본 시각을 둔다.
  const base = {
    ...(allDay ? emptySchedule() : emptySchedule(start.time, end.time)),
    endDays: daysBetween(start.date, end.date),
    allDay,
  }
  const music = (value: Music): Music =>
    keepPieces ? { runThrough: value.runThrough, pieceIds: value.pieceIds } : base.music
  if (!event.split) return { ...base, music: music(event) }
  const load = (value: EventSplit['first']): Segment => ({
    ...music(value),
    some: value.partIds.length > 0,
    partIds: value.partIds,
  })
  return {
    ...base,
    split: true,
    secondStart: toKstParts(event.split.secondStartsAt).time,
    first: load(event.split.first),
    second: load(event.split.second),
  }
}

/** 저장할 값 중 시간과 연습 구성. 연습이 아니면 나누지 않는다. */
export function scheduleInput(
  schedule: Schedule,
  date: string,
  rehearsal: boolean,
  hasConcert: boolean,
): Pick<EventInput, 'startsAt' | 'endsAt' | 'runThrough' | 'pieceIds' | 'split'> {
  // 공연이 없으면 고를 곡이 없어 기본값(런쓰루)으로 보낸다.
  const music = ({ runThrough, pieceIds }: Music): Music =>
    hasConcert && !runThrough ? { runThrough, pieceIds } : { runThrough: true, pieceIds: [] }
  const part = (value: Segment) => ({ ...music(value), partIds: value.some ? value.partIds : [] })
  const { allDay } = schedule
  const endDate = date && addDays(date, schedule.endDays)
  // 자정을 넘기는 연습에서 2부 시각이 시작보다 이르면 다음 날이다.
  const secondDate = date && schedule.endDays > 0 && schedule.secondStart < schedule.startTime ? addDays(date, 1) : date
  return {
    startsAt: fromKstParts(date, allDay ? ALL_DAY_TIME.start : schedule.startTime),
    endsAt: fromKstParts(endDate, allDay ? ALL_DAY_TIME.end : schedule.endTime),
    ...music(schedule.music),
    split:
      rehearsal && schedule.split
        ? {
            secondStartsAt: fromKstParts(secondDate, schedule.secondStart),
            first: part(schedule.first),
            second: part(schedule.second),
          }
        : null,
  }
}

export interface ScheduleErrors {
  startTime?: string
  endTime?: string
  pieceIds?: string
  secondStart?: string
  first?: string
  second?: string
}

export function validateSchedule(
  schedule: Schedule,
  { rehearsal, hasConcert, targetPartIds }: { rehearsal: boolean; hasConcert: boolean; targetPartIds: string[] },
): ScheduleErrors {
  const errors: ScheduleErrors = {}
  const { startTime, endTime, split, secondStart, first, second } = schedule
  const { endDays, allDay } = schedule
  if (endDays < 0) errors.endTime = '종료일은 시작일보다 빠를 수 없어요'
  if (!allDay) {
    if (!startTime) errors.startTime = '시작 시각을 입력해 주세요'
    if (!endTime) errors.endTime ??= '종료 시각을 입력해 주세요'
    else if (startTime && endDays === 0 && endTime <= startTime) {
      errors.endTime = '종료 시각은 시작 시각보다 늦어야 해요. 다음 날 끝나면 종료일을 바꿔 주세요'
    }
  }
  if (!rehearsal) return errors

  const noPiece = (music: Music) => hasConcert && !music.runThrough && music.pieceIds.length === 0
  if (!split) {
    if (noPiece(schedule.music)) errors.pieceIds = '연습할 곡을 하나 이상 골라 주세요'
    return errors
  }
  if (!secondStart) errors.secondStart = '2부 시작 시각을 입력해 주세요'
  else if (
    endDays === 0
      ? secondStart <= startTime || secondStart >= endTime
      : secondStart === startTime || (secondStart < startTime && secondStart >= endTime)
  ) {
    errors.secondStart = '2부 시작은 시작과 종료 사이여야 해요'
  }
  for (const [key, value] of [['first', first], ['second', second]] as const) {
    if (value.some && value.partIds.length === 0) errors[key] = '참석 파트를 하나 이상 골라 주세요'
    else if (noPiece(value)) errors[key] = '연습할 곡을 하나 이상 골라 주세요'
  }
  if (first.some && second.some && !errors.first && !errors.second) {
    const chosen = new Set([...first.partIds, ...second.partIds])
    if (targetPartIds.some((id) => !chosen.has(id))) {
      errors.second = '1부에도 2부에도 참석하지 않는 파트가 있어요'
    }
  }
  return errors
}

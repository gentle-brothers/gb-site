import { memberWindow, type EventFormOptions } from '@gentle-brothers/shared'
import type { Schedule, Segment } from './schedule'

/** 파트 목록을 짧게 부른다. 기본 묶음이 통째로 들어 있으면 묶음 이름을 쓴다. */
export function partsLabel(options: EventFormOptions, partIds: string[]): string {
  const rest = new Set(partIds)
  const names: string[] = []
  for (const group of options.groups.filter((g) => g.kind === 'DEFAULT')) {
    if (group.partIds.length && group.partIds.every((id) => rest.has(id))) {
      names.push(group.name)
      group.partIds.forEach((id) => rest.delete(id))
    }
  }
  return [...names, ...options.parts.filter((p) => rest.has(p.id)).map((p) => p.name)].join(', ')
}

/** 일괄 등록 회차의 한 줄 요약 */
export function scheduleSummary(options: EventFormOptions, schedule: Schedule): string[] {
  const pieces = (music: { runThrough: boolean; pieceIds: string[] }) =>
    !options.concert
      ? ''
      : music.runThrough
        ? '런쓰루'
        : options.concert.pieces.filter((p) => music.pieceIds.includes(p.id)).map((p) => p.title).join(', ') ||
          '곡 미선택'
  const join = (...items: string[]) => items.filter(Boolean).join(' · ')
  const time = `${schedule.startTime} ~ ${schedule.endTime}`
  if (!schedule.split) return [join(time, pieces(schedule.music))]
  const who = (value: Segment) => (value.some ? partsLabel(options, value.partIds) || '파트 미선택' : '전체')
  return [
    `${time} (2부 ${schedule.secondStart})`,
    `1부 ${join(who(schedule.first), pieces(schedule.first))}`,
    `2부 ${join(who(schedule.second), pieces(schedule.second))}`,
  ]
}

/** 파트별 출석 기준. 기준 시각이 같은 파트끼리 묶는다. */
export function attendanceRows(options: EventFormOptions, schedule: Schedule, targetPartIds: string[]) {
  const split = {
    secondStartsAt: schedule.secondStart,
    first: { partIds: schedule.first.some ? schedule.first.partIds : [] },
    second: { partIds: schedule.second.some ? schedule.second.partIds : [] },
  }
  const rows = new Map<string, string[]>()
  for (const partId of targetPartIds) {
    const window = memberWindow({ startsAt: schedule.startTime, endsAt: schedule.endTime, split }, partId)
    const key = window ? `${window.startsAt} ~ ${window.endsAt}` : '참석 안 함'
    rows.set(key, [...(rows.get(key) ?? []), partId])
  }
  return [...rows].map(([time, ids]) => ({
    label: ids.length === targetPartIds.length ? '대상 전체' : partsLabel(options, ids),
    time,
  }))
}

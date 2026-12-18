import { isAllDay, type AfterPartyInput, type EventDto } from '@gentle-brothers/shared'
import { fromKstParts, toKstParts } from './labels'
import { addDays } from './schedule'

/** 화면에서 다루는 뒤풀이 입력 */
export interface PartyDraft {
  on: boolean
  time: string
  place: AfterPartyInput['place']
  chatUrl: string
}

export function partyFrom(source: EventDto | null): PartyDraft {
  const party = source?.afterParty
  if (party) return { on: true, time: toKstParts(party.startsAt).time, place: party.place, chatUrl: party.chatUrl ?? '' }
  const end = source && !isAllDay(source) ? toKstParts(source.endsAt).time : ''
  return { on: false, time: end, place: null, chatUrl: '' }
}

/** 시작 시각보다 이른 시각은 자정을 넘긴 다음 날로 본다. 시각이 비어 있으면 빈 문자열을 보내 검증에 걸리게 한다. */
export function partyInput(party: PartyDraft, date: string, eventStart: string) {
  if (!party.on) return null
  const day = party.time < eventStart ? addDays(date, 1) : date
  return { startsAt: party.time ? fromKstParts(day, party.time) : '', place: party.place, chatUrl: party.chatUrl.trim() || null }
}

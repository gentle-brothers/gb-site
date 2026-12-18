import type { EventVenueRequest } from '@gentle-brothers/shared'
import type {
  EventBulkInput,
  EventDetailDto,
  EventDto,
  EventFormOptions,
  EventInput,
  EventListItem,
  EventListPage,
  VoteInput,
  VoteRoster, VoteNudgeResult } from '@gentle-brothers/shared'
import { api } from '@/lib/api'

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const getEventFormOptions = () => api<EventFormOptions>('/events/form-options')
/** 기간 안의 일정 전부. 한 번에 다 오지 않으면 커서를 따라 이어 받는다. */
export async function getEvents(from: string, to: string): Promise<EventListItem[]> {
  const items: EventListItem[] = []
  let cursor: string | null = null
  do {
    const query: string = new URLSearchParams({ from, to, limit: '100', ...(cursor ? { cursor } : {}) }).toString()
    const page: EventListPage = await api<EventListPage>(`/events?${query}`)
    items.push(...page.items)
    cursor = page.nextCursor
  } while (cursor)
  return items
}
export const getEvent = (id: string) => api<EventDetailDto>(`/events/${id}`)
export const getVoteRoster = (id: string) => api<VoteRoster>(`/events/${id}/votes`)
export const castVote = ({ id, ...body }: VoteInput & { id: string }) =>
  api<void>(`/events/${id}/votes/me`, json('PUT', body))
export const createEvent = (body: EventInput) => api<EventDto>('/events', json('POST', body))
export const createEvents = (body: EventBulkInput) =>
  api<{ items: EventDto[] }>('/events/bulk', json('POST', body))
export const updateEvent = (id: string, body: EventInput) =>
  api<EventDto>(`/events/${id}`, json('PUT', body))
export const deleteEvent = (id: string) => api<void>(`/events/${id}`, { method: 'DELETE' })

export const postVoteNudge = (eventId: string) =>
  api<VoteNudgeResult>(`/events/${eventId}/vote-nudge`, { method: 'POST' })

export const putAfterPartyResponse = ({ id, attending }: { id: string; attending: boolean }) =>
  api<void>(`/events/${id}/after-party/me`, json('PUT', { attending }))

export const postAfterPartyNudge = (eventId: string) =>
  api<VoteNudgeResult>(`/events/${eventId}/after-party/nudge`, { method: 'POST' })

export const postChatClick = (eventId: string) =>
  api<void>(`/events/${eventId}/after-party/chat-click`, { method: 'POST' })

export const postChatNudge = (eventId: string) =>
  api<VoteNudgeResult>(`/events/${eventId}/after-party/chat-nudge`, { method: 'POST' })

export const createEventVenue = (body: EventVenueRequest) =>
  api<{ id: string }>('/events/venue', json('POST', body))

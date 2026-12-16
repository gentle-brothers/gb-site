import type { EventBulkInput, EventDto, EventFormOptions, EventInput } from '@gentle-brothers/shared'
import { api } from '@/lib/api'

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const getEventFormOptions = () => api<EventFormOptions>('/events/form-options')
export const getUpcomingEvents = () =>
  api<{ items: EventDto[] }>('/events/upcoming').then((r) => r.items)
export const getPastEvents = () => api<{ items: EventDto[] }>('/events/past').then((r) => r.items)
export const getEvent = (id: string) => api<EventDto>(`/events/${id}`)
export const createEvent = (body: EventInput) => api<EventDto>('/events', json('POST', body))
export const createEvents = (body: EventBulkInput) =>
  api<{ items: EventDto[] }>('/events/bulk', json('POST', body))
export const updateEvent = (id: string, body: EventInput) =>
  api<EventDto>(`/events/${id}`, json('PUT', body))
export const deleteEvent = (id: string) => api<void>(`/events/${id}`, { method: 'DELETE' })

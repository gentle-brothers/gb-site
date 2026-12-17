import type { AttendanceDto, CheckLocationInput, MyAttendanceDto, EventAttendanceDto, AttendanceRequestInput } from '@gentle-brothers/shared'
import { api } from '@/lib/api'

export type CheckKind = 'check-in' | 'check-out'

export const postCheck = ({ eventId, kind, ...location }: CheckLocationInput & { eventId: string; kind: CheckKind }) =>
  api<AttendanceDto>(`/events/${eventId}/${kind}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(location),
  })

export const getMyAttendance = (year?: number) => api<MyAttendanceDto>(`/attendance/me${year ? `?year=${year}` : ''}`)

export const getEventAttendance = (eventId: string) => api<EventAttendanceDto>(`/events/${eventId}/attendance`)

export const postAttendanceRequest = ({ eventId, ...input }: AttendanceRequestInput & { eventId: string }) =>
  api<{ hasLeader: boolean }>(`/events/${eventId}/attendance-request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })

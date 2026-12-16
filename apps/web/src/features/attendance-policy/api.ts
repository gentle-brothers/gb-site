import type { AttendancePolicyDto, AttendancePolicyInput } from '@gentle-brothers/shared'
import { api } from '@/lib/api'

export const getAttendancePolicy = () => api<AttendancePolicyDto>('/attendance-policy')

export const saveAttendancePolicy = (body: AttendancePolicyInput) =>
  api<AttendancePolicyDto>('/attendance-policy', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

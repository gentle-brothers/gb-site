import type {
  CreatePartGroupRequest,
  PartGroupList,
  PartGroupSummary,
  UpdatePartGroupRequest,
} from '@gentle-brothers/shared'
import { api } from '@/lib/api'

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const getPartGroups = () => api<PartGroupList>('/part-groups')
export const createPartGroup = (body: CreatePartGroupRequest) =>
  api<PartGroupSummary>('/part-groups', json('POST', body))
export const updatePartGroup = (id: string, body: UpdatePartGroupRequest) =>
  api<PartGroupSummary>(`/part-groups/${id}`, json('PATCH', body))
export const deletePartGroup = (id: string) =>
  api<void>(`/part-groups/${id}`, { method: 'DELETE' })
export const reorderPartGroups = (ids: string[]) =>
  api<void>('/part-groups/order', json('PUT', { ids }))

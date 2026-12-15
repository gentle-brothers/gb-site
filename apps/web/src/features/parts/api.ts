import type {
  CreatePartRequest,
  PartSummary,
  UpdatePartRequest,
} from '@gentle-brothers/shared'
import { api } from '@/lib/api'

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const getParts = () =>
  api<{ items: PartSummary[] }>('/parts').then((r) => r.items)
export const createPart = (body: CreatePartRequest) =>
  api<PartSummary>('/parts', json('POST', body))
export const updatePart = (id: string, body: UpdatePartRequest) =>
  api<PartSummary>(`/parts/${id}`, json('PATCH', body))
export const reorderParts = (ids: string[]) =>
  api<void>('/parts/order', json('PUT', { ids }))

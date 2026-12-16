import type {
  CreatePartRequest,
  PartOption,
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
export const deletePart = (id: string) => api<void>(`/parts/${id}`, { method: 'DELETE' })
export const reorderParts = (ids: string[]) =>
  api<void>('/parts/order', json('PUT', { ids }))

/** 가입 신청의 파트 선택지. 공개한 파트만 온다. */
export const getPartOptions = () =>
  api<{ items: PartOption[] }>('/parts/options').then((r) => r.items)

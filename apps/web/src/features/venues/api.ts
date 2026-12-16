import type {
  CreateVenueRequest,
  UpdateVenueRequest,
  VenueSummary,
} from '@gentle-brothers/shared'
import { api } from '@/lib/api'

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const getVenues = () =>
  api<{ items: VenueSummary[] }>('/venues').then((r) => r.items)
export const createVenue = (body: CreateVenueRequest) =>
  api<VenueSummary>('/venues', json('POST', body))
export const updateVenue = (id: string, body: UpdateVenueRequest) =>
  api<VenueSummary>(`/venues/${id}`, json('PATCH', body))

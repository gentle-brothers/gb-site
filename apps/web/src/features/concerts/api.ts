import type { ConcertDto, ConcertInput, PieceInput, PieceOrderInput } from '@gentle-brothers/shared'
import { api } from '@/lib/api'

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const getConcerts = () => api<{ items: ConcertDto[] }>('/concerts').then((r) => r.items)
export const createConcert = (body: ConcertInput) => api<ConcertDto>('/concerts', json('POST', body))
export const updateConcert = (id: string, body: ConcertInput) =>
  api<ConcertDto>(`/concerts/${id}`, json('PUT', body))
export const addPiece = (concertId: string, body: PieceInput) =>
  api<ConcertDto>(`/concerts/${concertId}/pieces`, json('POST', body))
export const updatePiece = (concertId: string, pieceId: string, body: PieceInput) =>
  api<ConcertDto>(`/concerts/${concertId}/pieces/${pieceId}`, json('PUT', body))
export const removePiece = (concertId: string, pieceId: string) =>
  api<ConcertDto>(`/concerts/${concertId}/pieces/${pieceId}`, { method: 'DELETE' })
export const reorderPieces = (concertId: string, pieces: PieceOrderInput['pieces']) =>
  api<ConcertDto>(`/concerts/${concertId}/pieces/order`, json('PUT', { pieces }))

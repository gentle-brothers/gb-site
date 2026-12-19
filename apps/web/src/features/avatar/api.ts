import type { AvatarDto, AvatarUploadRequest, AvatarUploadResponse, SaveAvatarRequest } from '@gentle-brothers/shared'
import { api } from '@/lib/api'

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const requestAvatarUpload = (body: AvatarUploadRequest) =>
  api<AvatarUploadResponse>('/profile/avatar/upload', json('POST', body))
export const saveAvatar = (body: SaveAvatarRequest) => api<AvatarDto>('/profile/avatar', json('PUT', body))
export const deleteAvatar = () => api<void>('/profile/avatar', { method: 'DELETE' })

/** 서명된 주소로 저장소에 직접 올린다. 서버를 거치지 않는다. */
export async function putToStorage(ticket: { url: string; headers: Record<string, string> }, blob: Blob) {
  const res = await fetch(ticket.url, { method: 'PUT', headers: ticket.headers, body: blob })
  if (!res.ok) throw new Error(`upload failed (${res.status})`)
}

import type {
  ChangeMemberStatusRequest,
  MemberDetail,
  MemberListResponse,
  UpdateMemberRequest,
} from '@gentle-brothers/shared'
import { api } from '@/lib/api'

export interface MemberFilters {
  q: string
  partId: string
  memberType: string
  /** 쉼표로 구분한 상태. 비우면 서버 기본(활동, 휴단) */
  status: string
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
})

export const getMembers = (filters: MemberFilters) => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value)
  const query = params.toString()
  return api<MemberListResponse>(`/members${query ? `?${query}` : ''}`)
}

export const getMember = (id: string) => api<MemberDetail>(`/members/${id}`)

export const updateMember = (id: string, body: UpdateMemberRequest) =>
  api<MemberDetail>(`/members/${id}`, json('PATCH', body))

export const changeMemberStatus = (id: string, body: ChangeMemberStatusRequest) =>
  api<MemberDetail>(`/members/${id}/status`, json('POST', body))

export const unlinkAccount = (id: string, accountId: string) =>
  api<MemberDetail>(`/members/${id}/auth-accounts/${accountId}`, json('DELETE'))

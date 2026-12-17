import type {
  InviteBulkRequest,
  InviteBulkRow,
  InviteDto,
  InviteListItem,
  InviteMemberRequest,
} from '@gentle-brothers/shared'
import { api } from '@/lib/api'

const post = <T>(path: string, body?: unknown) =>
  api<T>(path, {
    method: 'POST',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  })

export const getInvites = () => api<{ items: InviteListItem[] }>('/invites').then((r) => r.items)
export const inviteMember = (body: InviteMemberRequest) => post<{ id: string; invite: InviteDto }>('/invites/members', body)
export const inviteMany = (body: InviteBulkRequest) => post<{ rows: InviteBulkRow[] }>('/invites/members/bulk', body)
export const issueInvite = (memberId: string) => post<InviteDto>(`/invites/${memberId}`)
export const issueMissingInvites = () => post<{ issued: number }>('/invites/bulk')

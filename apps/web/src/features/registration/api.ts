import type {
  BulkRegisterResponse,
  BulkRow,
  DuplicateMember,
  RegisterMemberRequest,
} from '@gentle-brothers/shared'
import { api } from '@/lib/api'

const post = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const registerMember = (body: RegisterMemberRequest) =>
  api<{ id: string }>('/members/registrations', post(body))

export const findDuplicates = (name: string, partId: string) =>
  api<{ items: DuplicateMember[] }>(
    `/members/registrations/duplicates?name=${encodeURIComponent(name)}&partId=${partId}`,
  ).then((r) => r.items)

export const bulkRegister = (rows: BulkRow[], dryRun: boolean) =>
  api<BulkRegisterResponse>('/members/registrations/bulk', post({ rows, dryRun }))

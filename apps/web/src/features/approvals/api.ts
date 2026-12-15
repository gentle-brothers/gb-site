import type {
  ApprovalCounts,
  ApprovalDetail,
  ApprovalListItem,
  ApprovalTab,
  MergeCandidate,
  MergeMemberRequest,
} from '@gentle-brothers/shared'
import { api } from '@/lib/api'

const post = (body?: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body ?? {}),
})

export const getApprovals = (tab: ApprovalTab) =>
  api<{ items: ApprovalListItem[]; counts: ApprovalCounts }>(
    `/approvals?tab=${tab}`,
  )
export const getApproval = (id: string) =>
  api<ApprovalDetail>(`/approvals/${id}`)
export const searchMergeTargets = (id: string, q: string) =>
  api<{ items: MergeCandidate[] }>(
    `/approvals/${id}/merge-targets?q=${encodeURIComponent(q)}`,
  ).then((r) => r.items)

export const approve = (id: string, joinedYear?: number) =>
  api<void>(`/approvals/${id}/approve`, post({ joinedYear }))
export const merge = (id: string, body: MergeMemberRequest) =>
  api<void>(`/approvals/${id}/merge`, post(body))
export const reject = (id: string, reason: string) =>
  api<void>(`/approvals/${id}/reject`, post({ reason }))
export const undo = (id: string) => api<void>(`/approvals/${id}/undo`, post())

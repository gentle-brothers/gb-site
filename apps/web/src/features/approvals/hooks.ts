import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ApprovalTab, MergeMemberRequest } from '@gentle-brothers/shared'
import {
  approve,
  getApproval,
  getApprovals,
  merge,
  reject,
  searchMergeTargets,
  undo,
} from './api'

const approvalsKey = ['approvals'] as const

export function useApprovals(tab: ApprovalTab) {
  return useQuery({
    queryKey: [...approvalsKey, 'list', tab],
    queryFn: () => getApprovals(tab),
    staleTime: 15_000,
  })
}

/** 관리 메뉴의 "가입 승인" 대기 건수. */
export function useWaitingCount() {
  return useApprovals('waiting').data?.counts.waiting
}

export function useApproval(id: string | undefined) {
  return useQuery({
    queryKey: [...approvalsKey, 'detail', id],
    queryFn: () => getApproval(id!),
    enabled: !!id,
  })
}

export function useMergeTargets(id: string, q: string) {
  return useQuery({
    queryKey: [...approvalsKey, 'targets', id, q],
    queryFn: () => searchMergeTargets(id, q),
    placeholderData: keepPreviousData,
  })
}

/** 처리하면 목록, 상세, 대기 건수가 모두 바뀌므로 가입 승인 관련 조회를 한꺼번에 다시 불러온다. */
function useProcess<V>(fn: (vars: V) => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: approvalsKey }),
  })
}

export const useApprove = () =>
  useProcess(({ id, joinedYear }: { id: string; joinedYear?: number }) =>
    approve(id, joinedYear),
  )
export const useMerge = () =>
  useProcess(({ id, ...body }: MergeMemberRequest & { id: string }) =>
    merge(id, body),
  )
export const useReject = () =>
  useProcess(({ id, reason }: { id: string; reason: string }) =>
    reject(id, reason),
  )
export const useUndo = () => useProcess((id: string) => undo(id))

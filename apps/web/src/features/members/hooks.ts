import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ChangeMemberStatusRequest, MemberDetail, UpdateMemberRequest } from '@gentle-brothers/shared'
import { partsQueryKey } from '@/features/parts/hooks'
import {
  changeMemberStatus,
  getMember,
  getMembers,
  unlinkAccount,
  updateMember,
  type MemberFilters,
} from './api'

const membersKey = ['members'] as const

export function useMembers(filters: MemberFilters) {
  return useQuery({
    queryKey: [...membersKey, 'list', filters],
    queryFn: () => getMembers(filters),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  })
}

export function useMember(id: string | undefined) {
  return useQuery({
    queryKey: [...membersKey, 'detail', id],
    queryFn: () => getMember(id!),
    enabled: !!id,
  })
}

/** 단원을 고치면 상세는 응답으로 바로 바꾸고, 목록과 파트별 단원 수는 다시 불러온다. */
function useAfterChange(id: string) {
  const queryClient = useQueryClient()
  return (detail: MemberDetail) => {
    queryClient.setQueryData([...membersKey, 'detail', id], detail)
    void queryClient.invalidateQueries({ queryKey: [...membersKey, 'list'] })
    void queryClient.invalidateQueries({ queryKey: partsQueryKey })
  }
}

export function useUpdateMember(id: string) {
  const after = useAfterChange(id)
  return useMutation({ mutationFn: (body: UpdateMemberRequest) => updateMember(id, body), onSuccess: after })
}

export function useChangeMemberStatus(id: string) {
  const after = useAfterChange(id)
  return useMutation({
    mutationFn: (body: ChangeMemberStatusRequest) => changeMemberStatus(id, body),
    onSuccess: after,
  })
}

export function useUnlinkAccount(id: string) {
  const after = useAfterChange(id)
  return useMutation({ mutationFn: (accountId: string) => unlinkAccount(id, accountId), onSuccess: after })
}

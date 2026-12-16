import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { BulkRow, RegisterMemberRequest } from '@gentle-brothers/shared'
import { partsQueryKey } from '@/features/parts/hooks'
import { bulkRegister, findDuplicates, registerMember } from './api'

/** 등록하면 파트별 단원 수가 바뀌므로 파트 목록을 다시 불러온다. */
function useRefreshParts() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: partsQueryKey })
}

export function useRegisterMember() {
  const refresh = useRefreshParts()
  return useMutation({
    mutationFn: (body: RegisterMemberRequest) => registerMember(body),
    onSuccess: refresh,
  })
}

export const useCheckDuplicates = () =>
  useMutation({
    mutationFn: ({ name, partId }: { name: string; partId: string }) =>
      findDuplicates(name, partId),
  })

/** 미리보기(dryRun)는 저장하지 않으므로 파트 목록을 새로 불러오지 않는다. */
export function useBulkRegister() {
  const refresh = useRefreshParts()
  return useMutation({
    mutationFn: ({ rows, dryRun }: { rows: BulkRow[]; dryRun: boolean }) =>
      bulkRegister(rows, dryRun),
    onSuccess: (data) => (data.dryRun ? undefined : refresh()),
  })
}

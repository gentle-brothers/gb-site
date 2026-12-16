import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { UpdatePartGroupRequest } from '@gentle-brothers/shared'
import {
  createPartGroup,
  deletePartGroup,
  getPartGroups,
  reorderPartGroups,
  updatePartGroup,
} from './api'

export const partGroupsQueryKey = ['part-groups'] as const

export const usePartGroups = () =>
  useQuery({ queryKey: partGroupsQueryKey, queryFn: getPartGroups })

function useInvalidatePartGroups() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: partGroupsQueryKey })
}

export function useCreatePartGroup() {
  const invalidate = useInvalidatePartGroups()
  return useMutation({ mutationFn: createPartGroup, onSuccess: invalidate })
}

export function useUpdatePartGroup() {
  const invalidate = useInvalidatePartGroups()
  return useMutation({
    mutationFn: ({ id, ...changes }: UpdatePartGroupRequest & { id: string }) =>
      updatePartGroup(id, changes),
    onSuccess: invalidate,
  })
}

export function useDeletePartGroup() {
  const invalidate = useInvalidatePartGroups()
  return useMutation({ mutationFn: deletePartGroup, onSuccess: invalidate })
}

export function useReorderPartGroups() {
  const invalidate = useInvalidatePartGroups()
  return useMutation({
    mutationFn: reorderPartGroups,
    // 실패해도(목록이 바뀐 경우 등) 서버 기준으로 다시 맞춘다.
    onSettled: invalidate,
  })
}

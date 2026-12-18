import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { PartSummary, UpdatePartRequest } from '@gentle-brothers/shared'
import { createPart, deletePart, getPartOptions, getParts, reorderParts, updatePart } from './api'

export const partsQueryKey = ['parts'] as const
/** 파트 선택창의 선택지도 파트가 바뀌면 다시 불러오도록 함께 무효화한다. */
const partOptionsQueryKey = ['parts', 'options'] as const

export function usePartOptions() {
  return useQuery({ queryKey: partOptionsQueryKey, queryFn: getPartOptions })
}

export function useParts() {
  return useQuery({ queryKey: partsQueryKey, queryFn: getParts })
}

function useInvalidateParts() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: partsQueryKey }),
      // 파트의 악기군이나 공개 여부가 바뀌면 파트 묶음도 달라진다.
      queryClient.invalidateQueries({ queryKey: ['part-groups'] }),
    ])
}

export function useCreatePart() {
  const invalidate = useInvalidateParts()
  return useMutation({ mutationFn: createPart, onSuccess: invalidate })
}

export function useUpdatePart() {
  const invalidate = useInvalidateParts()
  return useMutation({
    mutationFn: ({ id, ...changes }: UpdatePartRequest & { id: string }) =>
      updatePart(id, changes),
    onSuccess: invalidate,
  })
}

export function useDeletePart() {
  const invalidate = useInvalidateParts()
  return useMutation({ mutationFn: deletePart, onSuccess: invalidate })
}

export function useReorderParts() {
  const queryClient = useQueryClient()
  const invalidate = useInvalidateParts()
  return useMutation({
    mutationFn: reorderParts,
    // 놓은 자리에 바로 보이도록 먼저 바꿔 둔다.
    onMutate: async (ids: string[]) => {
      await queryClient.cancelQueries({ queryKey: partsQueryKey, exact: true })
      queryClient.setQueryData<PartSummary[]>(partsQueryKey, (parts) =>
        parts && ids.map((id) => parts.find((part) => part.id === id)!).filter(Boolean),
      )
    },
    // 실패해도(목록이 바뀐 경우 등) 서버 기준으로 다시 맞춘다.
    onSettled: invalidate,
  })
}

export { partOptionsQueryKey }

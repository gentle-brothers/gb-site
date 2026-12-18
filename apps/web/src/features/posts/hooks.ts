import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { PostKind, UpdatePostRequest } from '@gentle-brothers/shared'
import { createPost, deletePost, getPost, getPostFormOptions, getPostReads, getPosts, markPostRead, updatePost } from './api'

export const postsQueryKey = ['posts'] as const

export function usePosts(kind?: PostKind) {
  return useInfiniteQuery({
    queryKey: [...postsQueryKey, 'list', kind ?? 'ALL'],
    queryFn: ({ pageParam }) => getPosts({ kind, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })
}

export function usePost(id: string | undefined) {
  return useQuery({
    queryKey: [...postsQueryKey, 'detail', id],
    queryFn: () => getPost(id!),
    enabled: !!id,
  })
}

export function usePostFormOptions() {
  return useQuery({ queryKey: [...postsQueryKey, 'form-options'], queryFn: getPostFormOptions })
}

function useInvalidatePosts() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: postsQueryKey })
}

export function useCreatePost() {
  const invalidate = useInvalidatePosts()
  return useMutation({ mutationFn: createPost, onSuccess: invalidate })
}

export function useUpdatePost() {
  const invalidate = useInvalidatePosts()
  return useMutation({
    mutationFn: ({ id, ...changes }: UpdatePostRequest & { id: string }) => updatePost(id, changes),
    onSuccess: invalidate,
  })
}

export function useDeletePost() {
  const invalidate = useInvalidatePosts()
  return useMutation({ mutationFn: deletePost, onSuccess: invalidate })
}

/** 공지 읽은 사람 명단(PO-05) */
export function usePostReads(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...postsQueryKey, 'reads', id],
    queryFn: () => getPostReads(id!),
    enabled: !!id && enabled,
  })
}

/** 공지를 열면 읽음을 남기고 목록의 안 읽음 표시를 갱신한다. 여러 번 불러도 결과는 같다. */
export function useMarkRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: markPostRead,
    onSuccess: (_, id) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [...postsQueryKey, 'list'] }),
        queryClient.invalidateQueries({ queryKey: [...postsQueryKey, 'reads', id] }),
      ]),
  })
}

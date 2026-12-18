import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { PostKind, UpdatePostRequest } from '@gentle-brothers/shared'
import { createPost, deletePost, getPost, getPostFormOptions, getPosts, updatePost } from './api'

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

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from '@/components/ui/toast'
import type { PostDetailDto, PostKind, UpdatePostRequest } from '@gentle-brothers/shared'
import { createPost, deletePost, getPost, getPostFormOptions, getPostsHome, getPostReads, getPosts, markPostRead, updatePostReactions, updatePost } from './api'

export const postsQueryKey = ['posts'] as const

export function usePosts(kind?: PostKind) {
  return useInfiniteQuery({
    queryKey: [...postsQueryKey, 'list', kind ?? 'ALL'],
    queryFn: ({ pageParam }) => getPosts({ kind, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })
}

/** 홈 최근 공지 카드와 탭의 안 읽음 표시. 앱을 다시 볼 때 갱신된다. */
export function usePostsHome() {
  return useQuery({ queryKey: [...postsQueryKey, 'home'], queryFn: getPostsHome, staleTime: 30_000 })
}

export function useUnreadNoticeCount() {
  return usePostsHome().data?.unreadCount ?? 0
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
        queryClient.invalidateQueries({ queryKey: [...postsQueryKey, 'home'] }),
        queryClient.invalidateQueries({ queryKey: [...postsQueryKey, 'reads', id] }),
      ]),
  })
}

/** 반응 켜기·끄기. 누르는 즉시 보여 주고 서버가 돌려준 수로 맞춘다. */
export function useReact(postId: string) {
  const queryClient = useQueryClient()
  const key = [...postsQueryKey, 'detail', postId]
  return useMutation({
    mutationFn: (change: { add: string[]; remove: string[] }) => updatePostReactions(postId, change),
    onMutate: async ({ add, remove }) => {
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<PostDetailDto>(key)
      if (previous) {
        const next = previous.reactions
          .map((r) => (remove.includes(r.emoji) && r.mine ? { ...r, mine: false, count: r.count - 1 } : r))
          .map((r) => (add.includes(r.emoji) && !r.mine ? { ...r, mine: true, count: r.count + 1 } : r))
        for (const emoji of add) {
          if (!next.some((r) => r.emoji === emoji)) next.push({ emoji, count: 1, mine: true, people: [] })
        }
        queryClient.setQueryData<PostDetailDto>(key, { ...previous, reactions: next.filter((r) => r.count > 0) })
      }
      return { previous }
    },
    onSuccess: (reactions) => {
      queryClient.setQueryData<PostDetailDto>(key, (current) => current && { ...current, reactions })
    },
    onError: (_e, _v, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous)
      toast.add({ title: '반응을 남기지 못했어요. 다시 눌러 주세요.', priority: 'high' })
    },
  })
}

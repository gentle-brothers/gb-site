import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from '@/components/ui/toast'
import type { CreateCommentRequest, PostCommentDto, PostCommentVote, PostDetailDto, PostKind, UpdatePostRequest } from '@gentle-brothers/shared'
import { createComment, deleteComment, getComments, setCommentHidden, voteComment, createPost, deletePost, getPost, getPostFormOptions, getPostsHome, getPostReads, getPosts, markPostRead, updatePostReactions, updatePost } from './api'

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

const commentsKey = (postId: string) => [...postsQueryKey, 'comments', postId]

export function useComments(postId: string) {
  return useQuery({ queryKey: commentsKey(postId), queryFn: () => getComments(postId) })
}

export function useCreateComment(postId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateCommentRequest) => createComment(postId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: commentsKey(postId) }),
  })
}

export function useDeleteComment(postId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (commentId: string) => deleteComment(postId, commentId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: commentsKey(postId) }),
  })
}

export function useSetCommentHidden(postId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ commentId, hidden }: { commentId: string; hidden: boolean }) => setCommentHidden(postId, commentId, hidden),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: commentsKey(postId) }),
  })
}

/** 좋아요, 싫어요. 누르는 즉시 보여 주고 실패하면 되돌린다. */
export function useVoteComment(postId: string) {
  const queryClient = useQueryClient()
  const key = commentsKey(postId)
  const patch = (list: PostCommentDto[], id: string, fn: (c: PostCommentDto) => PostCommentDto): PostCommentDto[] =>
    list.map((c) => (c.id === id ? fn(c) : { ...c, replies: patch(c.replies, id, fn) }))
  return useMutation({
    mutationFn: ({ commentId, vote }: { commentId: string; vote: PostCommentVote | null }) => voteComment(postId, commentId, vote),
    onMutate: async ({ commentId, vote }) => {
      await queryClient.cancelQueries({ queryKey: key })
      const previous = queryClient.getQueryData<PostCommentDto[]>(key)
      if (previous) {
        queryClient.setQueryData<PostCommentDto[]>(
          key,
          patch(previous, commentId, (c) => ({
            ...c,
            myVote: vote,
            likes: c.likes - (c.myVote === 'LIKE' ? 1 : 0) + (vote === 'LIKE' ? 1 : 0),
            dislikes: c.dislikes - (c.myVote === 'DISLIKE' ? 1 : 0) + (vote === 'DISLIKE' ? 1 : 0),
          })),
        )
      }
      return { previous }
    },
    onSuccess: (result, { commentId }) => {
      queryClient.setQueryData<PostCommentDto[]>(key, (current) => current && patch(current, commentId, (c) => ({ ...c, ...result })))
    },
    onError: (_e, _v, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous)
      toast.add({ title: '반응을 남기지 못했어요. 다시 눌러 주세요.', priority: 'high' })
    },
  })
}

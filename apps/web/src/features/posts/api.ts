import type {
  CreateCommentRequest,
  CreatePostInput,
  PostCommentDto,
  PostCommentVote,
  PostCommentVoteDto,
  PostDetailDto,
  PostFormOptions,
  PostKind,
  PostHomeDto,
  PostListPage,
  PostReactionDto,
  PostReadsDto,
  UpdatePostRequest,
} from '@gentle-brothers/shared'
import { api } from '@/lib/api'

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const getPostFormOptions = () => api<PostFormOptions>('/posts/form-options')

export function getPosts(params: { kind?: PostKind; cursor?: string }) {
  const query = new URLSearchParams()
  if (params.kind) query.set('kind', params.kind)
  if (params.cursor) query.set('cursor', params.cursor)
  const qs = query.toString()
  return api<PostListPage>(`/posts${qs ? `?${qs}` : ''}`)
}

export const getPost = (id: string) => api<PostDetailDto>(`/posts/${id}`)
export const createPost = (body: CreatePostInput) => api<PostDetailDto>('/posts', json('POST', body))
export const updatePost = (id: string, body: UpdatePostRequest) =>
  api<PostDetailDto>(`/posts/${id}`, json('PATCH', body))
export const deletePost = (id: string) => api<void>(`/posts/${id}`, { method: 'DELETE' })
export const markPostRead = (id: string) => api<void>(`/posts/${id}/read`, { method: 'POST' })
export const getPostReads = (id: string) => api<PostReadsDto>(`/posts/${id}/reads`)
export const getPostsHome = () => api<PostHomeDto>('/posts/home')
export const updatePostReactions = (id: string, body: { add: string[]; remove: string[] }) =>
  api<PostReactionDto[]>(`/posts/${id}/reactions`, json('PATCH', body))

export const getComments = (postId: string) => api<PostCommentDto[]>(`/posts/${postId}/comments`)
export const createComment = (postId: string, body: CreateCommentRequest) =>
  api<PostCommentDto>(`/posts/${postId}/comments`, json('POST', body))
export const deleteComment = (postId: string, commentId: string) =>
  api<void>(`/posts/${postId}/comments/${commentId}`, { method: 'DELETE' })
export const setCommentHidden = (postId: string, commentId: string, hidden: boolean) =>
  api<void>(`/posts/${postId}/comments/${commentId}/hidden`, json('PATCH', { hidden }))
export const voteComment = (postId: string, commentId: string, vote: PostCommentVote | null) =>
  api<PostCommentVoteDto>(`/posts/${postId}/comments/${commentId}/vote`, json('PUT', { vote }))

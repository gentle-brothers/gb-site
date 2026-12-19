import { z } from 'zod';

export const COMMENT_MAX_LENGTH = 500;

export const PostCommentVote = { LIKE: 'LIKE', DISLIKE: 'DISLIKE' } as const;
export type PostCommentVote = (typeof PostCommentVote)[keyof typeof PostCommentVote];

export const createCommentSchema = z.object({
  body: z.string().trim().min(1, '댓글을 입력해 주세요').max(COMMENT_MAX_LENGTH, `댓글은 ${COMMENT_MAX_LENGTH}자까지 쓸 수 있어요`),
  /** 답글이면 달 댓글. 답글에는 다시 답글을 달 수 없다. */
  parentId: z.uuid().optional(),
});
export type CreateCommentRequest = z.infer<typeof createCommentSchema>;

export const setCommentHiddenSchema = z.object({ hidden: z.boolean() });
export type SetCommentHiddenRequest = z.infer<typeof setCommentHiddenSchema>;

/** 좋아요, 싫어요 중 하나를 고르거나(null이면 취소) */
export const setCommentVoteSchema = z.object({ vote: z.enum(['LIKE', 'DISLIKE']).nullable() });
export type SetCommentVoteRequest = z.infer<typeof setCommentVoteSchema>;

export interface PostCommentAuthorDto {
  id: string;
  name: string;
  /** 악기 약어(없으면 파트 이름) */
  partLabel: string | null;
  avatarUrl: string | null;
}

/**
 * VISIBLE 보통, HIDDEN 운영진이 가림(본문 없음), DELETED 답글이 있어 흔적만 남김(작성자, 본문 없음).
 */
export type PostCommentStatus = 'VISIBLE' | 'HIDDEN' | 'DELETED';

export interface PostCommentDto {
  id: string;
  parentId: string | null;
  status: PostCommentStatus;
  author: PostCommentAuthorDto | null;
  body: string | null;
  createdAt: string;
  likes: number;
  dislikes: number;
  myVote: PostCommentVote | null;
  /** 내가 쓴 댓글이라 지울 수 있다. */
  canDelete: boolean;
  /** 운영진이라 가리거나 가리기를 풀 수 있다. */
  canHide: boolean;
  /** 답글, 오래된 순. 답글에는 항상 빈 배열이다. */
  replies: PostCommentDto[];
}

/** 댓글 투표 결과 */
export interface PostCommentVoteDto {
  likes: number;
  dislikes: number;
  myVote: PostCommentVote | null;
}

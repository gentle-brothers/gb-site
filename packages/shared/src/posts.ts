import { z } from 'zod';
import type { EventTargetScope } from './index.js';

/** 공지는 운영진만 쓰고 읽음 기록이 있다. 소식은 누구나 쓰고 읽음 기록이 없다. */
export const PostKind = {
  NOTICE: 'NOTICE',
  NEWS: 'NEWS',
} as const;
export type PostKind = (typeof PostKind)[keyof typeof PostKind];

export const POST_TITLE_MAX_LENGTH = 60;
export const POST_BODY_MAX_LENGTH = 3000;
/** 목록에 보이는 본문 미리보기 길이 */
export const POST_PREVIEW_LENGTH = 100;

/**
 * 글 작성. 공지는 제목이 필수이고 소식은 제목 없이 본문만 써도 된다.
 * 대상 파트는 묶음을 화면에서 파트로 펼쳐 보낸다(일정과 같다). 대상은 저장한 뒤 바꿀 수 없다.
 */
export const createPostSchema = z
  .object({
    kind: z.enum(['NOTICE', 'NEWS'], { error: '글 종류를 골라 주세요' }),
    title: z
      .string()
      .trim()
      .max(POST_TITLE_MAX_LENGTH, { error: `제목은 ${POST_TITLE_MAX_LENGTH}자까지 입력할 수 있어요` })
      .default(''),
    body: z
      .string()
      .trim()
      .min(1, { error: '내용을 입력해 주세요' })
      .max(POST_BODY_MAX_LENGTH, { error: `내용은 ${POST_BODY_MAX_LENGTH}자까지 입력할 수 있어요` }),
    targetScope: z.enum(['ALL', 'PARTS']).default('ALL'),
    partIds: z
      .array(z.uuid())
      .default([])
      .refine((ids) => new Set(ids).size === ids.length, { error: '같은 파트를 두 번 고를 수 없어요' }),
  })
  .refine((v) => v.kind !== 'NOTICE' || v.title.length > 0, {
    error: '공지는 제목을 입력해 주세요',
    path: ['title'],
  })
  .refine((v) => v.targetScope === 'ALL' || v.partIds.length > 0, {
    error: '대상 파트를 하나 이상 골라 주세요',
    path: ['partIds'],
  })
  .refine((v) => v.targetScope === 'PARTS' || v.partIds.length === 0, {
    error: '전체 대상에는 파트를 지정할 수 없어요',
    path: ['partIds'],
  });
export type CreatePostInput = z.input<typeof createPostSchema>;
export type CreatePostRequest = z.output<typeof createPostSchema>;

/** 글 수정. 제목과 본문만 고친다(종류와 대상은 바꿀 수 없다). */
export const updatePostSchema = z.object({
  title: z
    .string()
    .trim()
    .max(POST_TITLE_MAX_LENGTH, { error: `제목은 ${POST_TITLE_MAX_LENGTH}자까지 입력할 수 있어요` })
    .default(''),
  body: z
    .string()
    .trim()
    .min(1, { error: '내용을 입력해 주세요' })
    .max(POST_BODY_MAX_LENGTH, { error: `내용은 ${POST_BODY_MAX_LENGTH}자까지 입력할 수 있어요` }),
});
export type UpdatePostRequest = z.output<typeof updatePostSchema>;

/** 글 목록 조회. 최신 글부터 준다. */
export const postListQuerySchema = z.object({
  kind: z.enum(['NOTICE', 'NEWS']).optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type PostListQuery = z.output<typeof postListQuerySchema>;

export interface PostAuthorDto {
  id: string;
  name: string;
  partName: string | null;
}

export interface PostSummaryDto {
  id: string;
  kind: PostKind;
  /** 소식은 비어 있을 수 있다. */
  title: string | null;
  /** 본문 앞부분 */
  preview: string;
  author: PostAuthorDto;
  targetScope: EventTargetScope;
  targetParts: { id: string; name: string }[];
  createdAt: string;
  /** 수정한 적이 있으면 마지막 수정 시각 */
  editedAt: string | null;
  /** 내가 아직 읽지 않은 공지인지. 소식은 항상 false다. */
  unread: boolean;
}

export interface PostDetailDto extends PostSummaryDto {
  body: string;
  /** 내가 고치고 지울 수 있는 글인지 (화면의 버튼 표시용. 최종 판단은 서버가 한다) */
  canEdit: boolean;
  canDelete: boolean;
}

export interface PostListPage {
  items: PostSummaryDto[];
  nextCursor: string | null;
}

/** 글 작성 화면의 선택지 */
export interface PostFormOptions {
  canWriteNotice: boolean;
  /** 소식에서 고를 수 있는 대상. 운영진은 모든 파트, 그 밖은 자기 파트 하나 */
  parts: { id: string; name: string }[];
}

import { z } from 'zod';
import type { EventTargetScope, PartGroupOption, PartSection } from './index.js';

/** 공지는 운영진만 쓰고 읽음 기록이 있다. 소식은 누구나 쓰고 읽음 기록이 없다. */
export const PostKind = {
  NOTICE: 'NOTICE',
  NEWS: 'NEWS',
} as const;
export type PostKind = (typeof PostKind)[keyof typeof PostKind];

export const POST_TITLE_MAX_LENGTH = 60;
/** 본문 글자 수(태그 제외) */
export const POST_BODY_MAX_LENGTH = 3000;
/** 본문 HTML 전체 크기. 표와 서식 태그 때문에 글자 수보다 넉넉하다. */
export const POST_BODY_HTML_MAX_LENGTH = 30000;
/** 한 글에 붙일 수 있는 서로 다른 이모지 수 */
export const POST_REACTION_MAX_KINDS = 30;
/**
 * 반응 이모지 한 개. 이모지 목록은 미리 등록하지 않고 모양만 검사한다.
 * (그림 문자 하나, 국기, 키캡 + 피부색·ZWJ 조합)
 * 디자인 가이드의 "이모지를 쓰지 않는다"는 장식 기준이라 반응은 예외다.
 */
const EMOJI_PATTERN =
  /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3)(?:[\uFE0F\u200D\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}]|\p{Extended_Pictographic}|\p{Regional_Indicator})*$/u;
export const postReactionEmojiSchema = z.string().max(32).regex(EMOJI_PATTERN, '이모지만 고를 수 있어요');
export const updatePostReactionsSchema = z
  .object({
    add: z.array(postReactionEmojiSchema).max(POST_REACTION_MAX_KINDS).default([]),
    remove: z.array(postReactionEmojiSchema).max(POST_REACTION_MAX_KINDS).default([]),
  });
export type UpdatePostReactionsRequest = z.infer<typeof updatePostReactionsSchema>;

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
      .max(POST_BODY_HTML_MAX_LENGTH, { error: '내용이 너무 길어요. 표나 서식을 줄여 주세요' }),
    targetScope: z.enum(['ALL', 'PARTS']).default('ALL'),
    partIds: z
      .array(z.uuid())
      .default([])
      .refine((ids) => new Set(ids).size === ids.length, { error: '같은 파트를 두 번 고를 수 없어요' }),
    /** 알림을 보낼지. 생략하면 공지는 보내고 소식은 보내지 않는다. */
    notify: z.boolean().optional(),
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
    .max(POST_BODY_HTML_MAX_LENGTH, { error: '내용이 너무 길어요. 표나 서식을 줄여 주세요' }),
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
  avatarUrl: string | null;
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

/** 반응을 남긴 사람. partLabel은 악기 약어(없으면 파트 이름) */
export interface PostReactorDto {
  id: string;
  name: string;
  partLabel: string | null;
  avatarUrl: string | null;
}

export interface PostReactionDto {
  emoji: string;
  count: number;
  /** 내가 눌렀는지 */
  mine: boolean;
  /** 누른 사람, 먼저 누른 순서 */
  people: PostReactorDto[];
}

export interface PostDetailDto extends PostSummaryDto {
  body: string;
  /** 먼저 달린 순서. 누른 사람이 있는 이모지만 온다 */
  reactions: PostReactionDto[];
  /** 내가 고치고 지울 수 있는 글인지 (화면의 버튼 표시용. 최종 판단은 서버가 한다) */
  canEdit: boolean;
  canDelete: boolean;
}

export interface PostListPage {
  items: PostSummaryDto[];
  nextCursor: string | null;
}

/** 글 작성 화면의 선택지. 대상 파트 고르기는 일정 화면과 같은 모양이다. */
export interface PostFormOptions {
  canWriteNotice: boolean;
  /** 소식에서 고를 수 있는 대상. 운영진은 모든 공개 파트, 그 밖은 자기 파트 하나 */
  parts: { id: string; name: string; section: PartSection | null; isActive: boolean }[];
  /** 파트 묶음. 운영진만 받는다(그 밖은 파트가 하나라 필요 없다). */
  groups: PartGroupOption[];
}

export interface PostReaderDto {
  id: string;
  name: string;
  partName: string | null;
  avatarUrl: string | null;
  /** 읽은 시각. 안 읽은 사람은 null */
  readAt: string | null;
}

/**
 * 공지 읽음 현황(PO-05). 읽은 사람은 누구에게나 보이고, 안 읽은 사람은 쓴 사람과 운영진에게만 온다(그 밖은 null).
 * 대상은 활동 중인 단원 중 글쓴이를 뺀 대상 파트 단원이다.
 */
export interface PostReadsDto {
  targetCount: number;
  readCount: number;
  /** 최근에 읽은 순 */
  reads: PostReaderDto[];
  unread: PostReaderDto[] | null;
}

/** 홈 최근 공지 카드와 하단 탭의 안 읽음 표시(HOME-01). */
export interface PostHomeDto {
  /** 내가 아직 열어 보지 않은 공지 수 */
  unreadCount: number;
  /** 내가 볼 수 있는 가장 최근 공지. 없으면 null */
  latestNotice: PostSummaryDto | null;
}

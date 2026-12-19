import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ApiErrorCode,
  type CreateCommentRequest,
  type PostCommentDto,
  type PostCommentVote,
  type PostCommentVoteDto,
} from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { isStaff } from './post-access.js';
import { PostNotificationsService } from './post-notifications.service.js';
import { PostsService } from './posts.service.js';

const commentSelect = {
  id: true,
  postId: true,
  parentId: true,
  authorId: true,
  body: true,
  hiddenAt: true,
  deletedAt: true,
  createdAt: true,
  author: { select: { id: true, name: true, avatarKey: true, part: { select: { abbreviation: true, name: true } } } },
  votes: { select: { memberId: true, value: true } },
} as const;

type Row = {
  id: string;
  parentId: string | null;
  authorId: string;
  body: string;
  hiddenAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  author: { id: string; name: string; avatarKey: string | null; part: { abbreviation: string | null; name: string } | null };
  votes: { memberId: string; value: PostCommentVote }[];
};

const forbidden = (message: string) => new ForbiddenException({ code: ApiErrorCode.POST_FORBIDDEN, message });
const fail = (message: string) => new BadRequestException({ code: ApiErrorCode.VALIDATION_FAILED, message });
const notFound = () => new NotFoundException('댓글을 찾을 수 없어요');

/**
 * 글 댓글(#106). 답글은 한 단계만. 지우기는 쓴 사람만 하고, 운영진은 가리기만 한다.
 * 답글이 달린 댓글을 지우면 자리만 남기고(DELETED) 답글은 그대로 둔다.
 */
@Injectable()
export class PostCommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posts: PostsService,
    private readonly storage: StorageService,
    private readonly notifications: PostNotificationsService,
  ) {}

  /** 오래된 순 댓글과 답글. 답글은 부모 아래에 모은다. */
  async list(user: AuthUser, postId: string): Promise<PostCommentDto[]> {
    await this.posts.visible(user, postId);
    const rows = await this.prisma.postComment.findMany({
      where: { postId },
      select: commentSelect,
      orderBy: { createdAt: 'asc' },
    });
    const replies = new Map<string, Row[]>();
    for (const r of rows) {
      if (r.parentId) replies.set(r.parentId, [...(replies.get(r.parentId) ?? []), r as Row]);
    }
    return rows
      .filter((r) => !r.parentId)
      .map((r) => this.toDto(user, r as Row, (replies.get(r.id) ?? []).map((c) => this.toDto(user, c, []))));
  }

  async create(user: AuthUser, postId: string, input: CreateCommentRequest): Promise<PostCommentDto> {
    await this.posts.visible(user, postId);
    if (input.parentId) {
      const parent = await this.prisma.postComment.findUnique({
        where: { id: input.parentId },
        select: { postId: true, parentId: true, deletedAt: true },
      });
      if (!parent || parent.postId !== postId) throw fail('답글을 달 댓글을 찾을 수 없어요');
      if (parent.parentId) throw fail('답글에는 답글을 달 수 없어요');
      if (parent.deletedAt) throw fail('지워진 댓글에는 답글을 달 수 없어요');
    }
    const row = await this.prisma.postComment.create({
      data: { postId, authorId: user.id, body: input.body, parentId: input.parentId ?? null },
      select: commentSelect,
    });
    await this.notifications.commented(row.id);
    return this.toDto(user, row as Row, []);
  }

  /** 내 댓글 지우기. 답글이 있으면 자리만 남긴다. */
  async remove(user: AuthUser, postId: string, commentId: string): Promise<void> {
    await this.posts.visible(user, postId);
    const comment = await this.find(postId, commentId);
    if (comment.authorId !== user.id) throw forbidden('내가 쓴 댓글만 지울 수 있어요');
    const replies = await this.prisma.postComment.count({ where: { parentId: comment.id } });
    if (replies > 0) {
      await this.prisma.postComment.update({
        where: { id: comment.id },
        data: { deletedAt: new Date(), body: '', hiddenAt: null, hiddenById: null },
      });
      await this.prisma.postCommentVote.deleteMany({ where: { commentId: comment.id } });
      return;
    }
    await this.prisma.postComment.delete({ where: { id: comment.id } });
    // 마지막 답글이 지워지면 자리만 남아 있던 부모 댓글도 함께 정리한다.
    if (comment.parentId) {
      const parent = await this.prisma.postComment.findUnique({
        where: { id: comment.parentId },
        select: { id: true, deletedAt: true, _count: { select: { replies: true } } },
      });
      if (parent?.deletedAt && parent._count.replies === 0) await this.prisma.postComment.delete({ where: { id: parent.id } });
    }
  }

  /** 운영진이 댓글을 가리거나 가리기를 푼다. 본문은 지우지 않는다. */
  async setHidden(user: AuthUser, postId: string, commentId: string, hidden: boolean): Promise<void> {
    await this.posts.visible(user, postId);
    if (!isStaff(user)) throw forbidden('운영진만 댓글을 가릴 수 있어요');
    const comment = await this.find(postId, commentId);
    if (comment.deletedAt) throw fail('지워진 댓글이에요');
    await this.prisma.postComment.update({
      where: { id: commentId },
      data: hidden ? { hiddenAt: new Date(), hiddenById: user.id } : { hiddenAt: null, hiddenById: null },
    });
  }

  /** 좋아요 또는 싫어요 하나만 남긴다. null이면 취소한다. 가려지거나 지워진 댓글에는 할 수 없다. */
  async vote(user: AuthUser, postId: string, commentId: string, vote: PostCommentVote | null): Promise<PostCommentVoteDto> {
    await this.posts.visible(user, postId);
    const comment = await this.find(postId, commentId);
    if (comment.deletedAt || comment.hiddenAt) throw fail('이 댓글에는 반응할 수 없어요');
    if (vote === null) {
      await this.prisma.postCommentVote.deleteMany({ where: { commentId, memberId: user.id } });
    } else {
      await this.prisma.postCommentVote.upsert({
        where: { commentId_memberId: { commentId, memberId: user.id } },
        create: { commentId, memberId: user.id, value: vote },
        update: { value: vote },
      });
    }
    const votes = await this.prisma.postCommentVote.findMany({ where: { commentId }, select: { memberId: true, value: true } });
    return summarize(votes, user.id);
  }

  private async find(postId: string, commentId: string) {
    const comment = await this.prisma.postComment.findUnique({
      where: { id: commentId },
      select: { id: true, postId: true, parentId: true, authorId: true, hiddenAt: true, deletedAt: true },
    });
    if (!comment || comment.postId !== postId) throw notFound();
    return comment;
  }

  private toDto(user: AuthUser, row: Row, replies: PostCommentDto[]): PostCommentDto {
    const status = row.deletedAt ? 'DELETED' : row.hiddenAt ? 'HIDDEN' : 'VISIBLE';
    const votes = summarize(row.votes, user.id);
    return {
      id: row.id,
      parentId: row.parentId,
      status,
      author:
        status === 'DELETED'
          ? null
          : {
              id: row.author.id,
              name: row.author.name,
              partLabel: row.author.part?.abbreviation ?? row.author.part?.name ?? null,
              avatarUrl: this.storage.urlOf(row.author.avatarKey),
            },
      body: status === 'VISIBLE' ? row.body : null,
      createdAt: row.createdAt.toISOString(),
      ...votes,
      canDelete: status !== 'DELETED' && row.authorId === user.id,
      canHide: status !== 'DELETED' && isStaff(user),
      replies,
    };
  }
}

function summarize(votes: { memberId: string; value: PostCommentVote }[], memberId: string): PostCommentVoteDto {
  return {
    likes: votes.filter((v) => v.value === 'LIKE').length,
    dislikes: votes.filter((v) => v.value === 'DISLIKE').length,
    myVote: votes.find((v) => v.memberId === memberId)?.value ?? null,
  };
}

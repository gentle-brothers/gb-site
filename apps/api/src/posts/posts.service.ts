import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ApiErrorCode,
  MemberStatus,
  POST_BODY_MAX_LENGTH,
  POST_REACTION_MAX_KINDS,
  POST_PREVIEW_LENGTH,
  PostKind,
  type CreatePostRequest,
  type PostDetailDto,
  type PostFormOptions,
  type PostListPage,
  type PostHomeDto,
  type PostListQuery,
  type PostReactionDto,
  type PostReaderDto,
  type PostReadsDto,
  type PostSummaryDto,
  type UpdatePostReactionsRequest,
  type UpdatePostRequest,
} from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import { StorageService } from '../storage/storage.service.js';
import { PartGroupsService } from '../members/part-groups.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PostNotificationsService } from './post-notifications.service.js';
import { preparePostBody, type PostBody } from './post-body.js';
import { canDelete, canEdit, canSee, canTarget, canWrite, isPostTarget, isStaff, visibleWhere } from './post-access.js';

const include = (memberId: string) =>
  ({
    author: { select: { id: true, name: true, avatarKey: true, part: { select: { name: true } } } },
    targetParts: { select: { part: { select: { id: true, name: true, sortOrder: true } } } },
    reads: { where: { memberId }, select: { memberId: true } },
  }) as const;

type Row = Awaited<ReturnType<PostsService['find']>>;

const forbidden = (message: string) => new ForbiddenException({ code: ApiErrorCode.POST_FORBIDDEN, message });
/** 본문을 정리하고, 태그를 뺀 글자 수를 검사한다. */
function checkedBody(raw: string): PostBody {
  const body = preparePostBody(raw);
  const fail = (message: string) =>
    new BadRequestException({ code: ApiErrorCode.VALIDATION_FAILED, message });
  if (!body.text) throw fail('내용을 입력해 주세요');
  if (body.text.length > POST_BODY_MAX_LENGTH) throw fail(`내용은 ${POST_BODY_MAX_LENGTH}자까지 입력할 수 있어요`);
  return body;
}

const notFound = () => new NotFoundException('글을 찾을 수 없어요');

/** 공지와 소식 (PO-01~03). 보이는 범위와 쓰는 권한은 post-access.ts에 있다. */
@Injectable()
export class PostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly partGroups: PartGroupsService,
    private readonly notifications: PostNotificationsService,
    private readonly storage: StorageService,
  ) {}

  /** 작성 화면의 선택지 */
  async formOptions(user: AuthUser): Promise<PostFormOptions> {
    const select = { id: true, name: true, section: true, isActive: true } as const;
    if (isStaff(user)) {
      const [parts, groups] = await Promise.all([
        this.prisma.part.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' }, select }),
        this.partGroups.options(),
      ]);
      return { canWriteNotice: true, parts, groups };
    }
    const mine = user.partId ? await this.prisma.part.findUnique({ where: { id: user.partId }, select }) : null;
    return { canWriteNotice: false, parts: mine ? [mine] : [], groups: [] };
  }

  /** 홈 카드와 탭 표시. 안 읽음은 목록의 unread와 같은 기준(내가 대상인 남의 공지 중 읽지 않은 것)이다. */
  async home(user: AuthUser): Promise<PostHomeDto> {
    const [latest, unreadCount] = await Promise.all([
      this.prisma.post.findFirst({
        where: { AND: [visibleWhere(user), { kind: PostKind.NOTICE }] },
        orderBy: { id: 'desc' },
        include: include(user.id),
      }),
      this.prisma.post.count({
        where: {
          kind: PostKind.NOTICE,
          authorId: { not: user.id },
          OR: [
            { targetScope: 'ALL' },
            ...(user.partId ? [{ targetParts: { some: { partId: user.partId } } }] : []),
          ],
          reads: { none: { memberId: user.id } },
        },
      }),
    ]);
    return { unreadCount, latestNotice: latest ? this.summary(user, latest) : null };
  }

  async list(user: AuthUser, query: PostListQuery): Promise<PostListPage> {
    const rows = await this.prisma.post.findMany({
      where: { AND: [visibleWhere(user), query.kind ? { kind: query.kind } : {}] },
      // id가 시간순(uuid v7)이라 id 내림차순이 최신순이다.
      orderBy: { id: 'desc' },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      include: include(user.id),
    });
    const page = rows.slice(0, query.limit);
    return {
      items: page.map((row) => this.summary(user, row)),
      nextCursor: rows.length > query.limit ? page.at(-1)!.id : null,
    };
  }

  async detail(user: AuthUser, id: string): Promise<PostDetailDto> {
    return this.toDetail(user, await this.visible(user, id));
  }

  /** 반응을 한꺼번에 켜고 끈다. 이미 켠 것을 또 켜도 같은 결과다. */
  async react(user: AuthUser, id: string, input: UpdatePostReactionsRequest): Promise<PostReactionDto[]> {
    await this.visible(user, id);
    const add = [...new Set(input.add)].filter((e) => !input.remove.includes(e));
    if (add.length > 0) {
      const kinds = new Set((await this.prisma.postReaction.findMany({ where: { postId: id }, select: { emoji: true } })).map((r) => r.emoji));
      for (const e of input.remove) kinds.delete(e);
      for (const e of add) kinds.add(e);
      if (kinds.size > POST_REACTION_MAX_KINDS) {
        throw new BadRequestException({ code: ApiErrorCode.VALIDATION_FAILED, message: '이 글에는 이모지를 더 붙일 수 없어요' });
      }
      await this.prisma.postReaction.createMany({
        data: add.map((emoji) => ({ postId: id, memberId: user.id, emoji })),
        skipDuplicates: true,
      });
    }
    if (input.remove.length > 0) {
      await this.prisma.postReaction.deleteMany({ where: { postId: id, memberId: user.id, emoji: { in: input.remove } } });
    }
    return this.reactions(id, user.id);
  }

  /** 먼저 달린 이모지 순서로 수와 내 반응을 만든다. */
  private async reactions(postId: string, memberId: string): Promise<PostReactionDto[]> {
    const rows = await this.prisma.postReaction.findMany({
      where: { postId },
      select: { emoji: true, memberId: true, member: { select: { name: true, avatarKey: true, part: { select: { abbreviation: true, name: true } } } } },
      orderBy: { createdAt: 'asc' },
    });
    const byEmoji = new Map<string, PostReactionDto>();
    for (const r of rows) {
      const item = byEmoji.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false, people: [] };
      item.count += 1;
      item.people.push({ id: r.memberId, name: r.member.name, partLabel: r.member.part?.abbreviation ?? r.member.part?.name ?? null, avatarUrl: this.storage.urlOf(r.member.avatarKey) });
      if (r.memberId === memberId) item.mine = true;
      byEmoji.set(r.emoji, item);
    }
    return [...byEmoji.values()];
  }

  async create(user: AuthUser, input: CreatePostRequest): Promise<PostDetailDto> {
    if (!canWrite(user, input.kind)) {
      throw forbidden(input.kind === PostKind.NOTICE ? '공지는 운영진만 쓸 수 있어요' : '지금은 글을 쓸 수 없어요');
    }
    if (!canTarget(user, input)) throw forbidden('내 파트가 아닌 파트에는 글을 보낼 수 없어요');
    const body = checkedBody(input.body);
    await this.assertParts(input.partIds);
    const row = await this.prisma.post.create({
      data: {
        kind: input.kind,
        title: input.title || null,
        body: body.html,
        targetScope: input.targetScope,
        authorId: user.id,
        targetParts: { create: input.partIds.map((partId) => ({ partId })) },
      },
      select: { id: true },
    });
    // 공지는 기본으로 알리고 소식은 쓴 사람이 고를 때만 알린다.
    if (input.notify ?? input.kind === PostKind.NOTICE) await this.notifications.created(row.id);
    return this.detail(user, row.id);
  }

  /** 제목과 본문만 고친다. 고친 글에는 수정 시각이 남고, 알림은 다시 보내지 않으며 읽음 기록은 그대로 둔다. */
  async update(user: AuthUser, id: string, input: UpdatePostRequest): Promise<PostDetailDto> {
    const row = await this.visible(user, id);
    if (!canEdit(user, row)) throw forbidden('쓴 사람만 고칠 수 있어요');
    if (row.kind === PostKind.NOTICE && !input.title) {
      throw new BadRequestException({ code: ApiErrorCode.VALIDATION_FAILED, message: '공지는 제목을 입력해 주세요' });
    }
    const title = input.title || null;
    const body = checkedBody(input.body);
    if (title !== row.title || body.html !== row.body) {
      await this.prisma.post.update({ where: { id }, data: { title, body: body.html, editedAt: new Date() } });
    }
    return this.detail(user, id);
  }

  /**
   * 공지를 열었을 때 읽음을 남긴다. 대상이 아니거나 내가 쓴 글이거나 소식이면 아무것도 하지 않는다.
   * 여러 번 불러도 처음 읽은 시각이 그대로 남는다.
   */
  async markRead(user: AuthUser, id: string): Promise<void> {
    const row = await this.visible(user, id);
    const target = { targetScope: row.targetScope, partIds: partIdsOf(row) };
    if (row.kind !== PostKind.NOTICE || row.authorId === user.id || !isPostTarget(user, target)) return;
    await this.prisma.postRead.createMany({ data: [{ postId: id, memberId: user.id }], skipDuplicates: true });
  }

  /** 읽은 사람 명단. 안 읽은 사람은 쓴 사람과 운영진에게만 준다. */
  async reads(user: AuthUser, id: string): Promise<PostReadsDto> {
    const row = await this.visible(user, id);
    if (row.kind !== PostKind.NOTICE) {
      throw new BadRequestException({ code: ApiErrorCode.VALIDATION_FAILED, message: '소식은 읽음을 기록하지 않아요' });
    }
    const partIds = partIdsOf(row);
    const members = await this.prisma.member.findMany({
      where: {
        status: MemberStatus.ACTIVE,
        id: { not: row.authorId },
        ...(row.targetScope === 'PARTS' ? { partId: { in: partIds } } : {}),
      },
      select: {
        id: true,
        name: true,
        avatarKey: true,
        part: { select: { name: true, sortOrder: true } },
        postReads: { where: { postId: id }, select: { readAt: true } },
      },
    });
    const people = members.map((m) => ({
      id: m.id,
      name: m.name,
      partName: m.part?.name ?? null,
      avatarUrl: this.storage.urlOf(m.avatarKey),
      sort: m.part?.sortOrder ?? Number.MAX_SAFE_INTEGER,
      readAt: m.postReads[0]?.readAt ?? null,
    }));
    const dto = (p: (typeof people)[number]): PostReaderDto => ({
      id: p.id, name: p.name, partName: p.partName, avatarUrl: p.avatarUrl, readAt: p.readAt?.toISOString() ?? null,
    });
    const reads = people
      .filter((p) => p.readAt)
      .sort((a, b) => b.readAt!.getTime() - a.readAt!.getTime())
      .map(dto);
    const showUnread = isStaff(user) || row.authorId === user.id;
    const unread = people
      .filter((p) => !p.readAt)
      .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'ko'))
      .map(dto);
    return { targetCount: people.length, readCount: reads.length, reads, unread: showUnread ? unread : null };
  }

  /** 읽음, 대상 파트가 함께 지워진다(연결 표의 cascade). */
  async remove(user: AuthUser, id: string): Promise<void> {
    const row = await this.visible(user, id);
    if (!canDelete(user, row)) throw forbidden('쓴 사람과 운영진만 지울 수 있어요');
    await this.prisma.post.delete({ where: { id } });
  }

  /** 있고 내가 볼 수 있는 글. 대상이 아닌 글은 있다는 사실도 알리지 않도록 404로 답한다. */
  private async visible(user: AuthUser, id: string) {
    const row = await this.find(id, user.id);
    if (!row || !canSee(user, { authorId: row.authorId, targetScope: row.targetScope, partIds: partIdsOf(row) })) {
      throw notFound();
    }
    return row;
  }

  private find(id: string, memberId: string) {
    return this.prisma.post.findUnique({ where: { id }, include: include(memberId) });
  }

  private async assertParts(partIds: string[]) {
    if (partIds.length === 0) return;
    const count = await this.prisma.part.count({ where: { id: { in: partIds }, isActive: true } });
    if (count !== partIds.length) {
      throw new BadRequestException('대상으로 고를 수 없는 파트가 있어요. 새로고침한 뒤 다시 골라 주세요');
    }
  }

  private summary(user: AuthUser, row: NonNullable<Row>): PostSummaryDto {
    const target = { targetScope: row.targetScope, partIds: partIdsOf(row) };
    return {
      id: row.id,
      kind: row.kind,
      title: row.title,
      preview: preparePostBody(row.body).text.slice(0, POST_PREVIEW_LENGTH),
      author: { id: row.author.id, name: row.author.name, partName: row.author.part?.name ?? null, avatarUrl: this.storage.urlOf(row.author.avatarKey) },
      targetScope: row.targetScope,
      targetParts: row.targetParts
        .map((t) => t.part)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map(({ id, name }) => ({ id, name })),
      createdAt: row.createdAt.toISOString(),
      editedAt: row.editedAt?.toISOString() ?? null,
      // 읽음 기록은 공지의 대상 단원에게만 남는다. 내가 쓴 공지와 대상이 아닌 운영진은 안 읽음이 아니다.
      unread:
        row.kind === PostKind.NOTICE && row.authorId !== user.id && isPostTarget(user, target) && row.reads.length === 0,
    };
  }

  private async toDetail(user: AuthUser, row: NonNullable<Row>): Promise<PostDetailDto> {
    return {
      ...this.summary(user, row),
      body: row.body,
      reactions: await this.reactions(row.id, user.id),
      canEdit: canEdit(user, row),
      canDelete: canDelete(user, row),
    };
  }
}

const partIdsOf = (row: { targetParts: { part: { id: string } }[] }) => row.targetParts.map((t) => t.part.id);

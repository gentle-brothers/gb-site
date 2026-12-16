import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApiErrorCode,
  type EventDto,
  type EventFormOptions,
  type EventInput,
  type PartSection,
} from '@gentle-brothers/shared';
import { AttendancePolicyService } from '../attendance/attendance-policy.service.js';
import type { AuthUser } from '../common/current-user.decorator.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PartGroupsService } from '../members/part-groups.service.js';
import { ConcertsService, pieceOrderBy, toPieceDto } from '../scores/concerts.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { canCreate, canManage, canSave, isAdmin, isStaff, leadingPartId } from './event-access.js';
import { VenuesService } from './venues.service.js';

const include = {
  venue: { select: { id: true, name: true } },
  targetParts: { include: { part: { select: { id: true, name: true, sortOrder: true } } } },
  concert: { include: { pieces: { orderBy: pieceOrderBy } } },
  pieces: { select: { pieceId: true } },
} as const;

type EventRow = Prisma.EventGetPayload<{ include: typeof include }>;

const toDto = (row: EventRow): EventDto => ({
  id: row.id,
  title: row.title,
  type: row.type,
  targetScope: row.targetScope,
  startsAt: row.startsAt.toISOString(),
  endsAt: row.endsAt.toISOString(),
  venue: row.venue,
  parts: row.targetParts
    .map((t) => t.part)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(({ id, name }) => ({ id, name })),
  memo: row.memo ?? '',
  canceledAt: row.canceledAt?.toISOString() ?? null,
  concert: row.concert
    ? { id: row.concert.id, name: row.concert.name, pieces: row.concert.pieces.map(toPieceDto) }
    : null,
  runThrough: row.runThrough,
  pieceIds: row.pieces.map((p) => p.pieceId),
});

const targetOf = (row: EventRow) => ({
  targetScope: row.targetScope,
  partIds: row.targetParts.map((t) => t.partId),
});

const forbidden = (message: string) =>
  new ForbiddenException({ code: ApiErrorCode.EVENT_FORBIDDEN, message });

/** 일정 (ST-04). 일정은 지우지 않고 취소(canceledAt)한다. */
@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: AttendancePolicyService,
    private readonly venues: VenuesService,
    private readonly partGroups: PartGroupsService,
    private readonly concerts: ConcertsService,
  ) {}

  async formOptions(user: AuthUser): Promise<EventFormOptions> {
    const canCreateAll = isStaff(user);
    const mine = leadingPartId(user);
    const canCreateParts = isAdmin(user) || mine !== null;
    // 아무것도 만들 수 없는 단원에게는 선택지를 주지 않는다.
    if (!canCreateAll && !canCreateParts) {
      return {
        canCreateAll,
        canCreateParts,
        requiredPart: null,
        venues: [],
        parts: [],
        groups: [],
        concert: null,
      };
    }
    const [venues, parts, groups, concert] = await Promise.all([
      this.venues.options(),
      this.prisma.part.findMany({
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true, section: true, isActive: true },
      }),
      this.partGroups.options(),
      this.concerts.current(),
    ]);
    const required = !isAdmin(user) && mine ? parts.find((p) => p.id === mine) : undefined;
    return {
      canCreateAll,
      canCreateParts,
      requiredPart: required ? { id: required.id, name: required.name } : null,
      venues,
      parts: parts.map((p) => ({ ...p, section: p.section as PartSection | null })),
      groups,
      concert: concert && { id: concert.id, name: concert.name, pieces: concert.pieces },
    };
  }

  /**
   * 아직 끝나지 않은 일정 중 내가 고칠 수 있는 것, 시작이 가까운 순.
   * 수정과 취소로 들어가는 임시 목록이다. 단원용 월별 목록은 #39에서 만든다.
   */
  async upcoming(user: AuthUser): Promise<EventDto[]> {
    const mine = leadingPartId(user);
    if (!isStaff(user) && !mine) return [];
    const rows = await this.prisma.event.findMany({
      where: {
        endsAt: { gte: new Date() },
        ...(isStaff(user) ? {} : { targetScope: 'PARTS', targetParts: { some: { partId: mine! } } }),
      },
      orderBy: [{ startsAt: 'asc' }, { createdAt: 'asc' }],
      take: 50,
      include,
    });
    return rows.map(toDto);
  }

  /** 수정 화면용. 고칠 수 있는 사람만 본다. */
  async get(user: AuthUser, id: string): Promise<EventDto> {
    const row = await this.find(id);
    this.assertManage(user, row);
    return toDto(row);
  }

  async create(user: AuthUser, input: EventInput): Promise<EventDto> {
    const partIds = input.targetScope === 'PARTS' ? input.partIds : [];
    if (!canCreate(user, { targetScope: input.targetScope, partIds })) {
      throw forbidden(
        input.targetScope === 'ALL'
          ? '전체 일정은 운영진만 만들 수 있어요'
          : '파트 일정은 내 파트를 포함해서 파트장, 악장, 수석, 부수석이 만들 수 있어요',
      );
    }
    await this.assertVenue(input.venueId);
    await this.assertParts(partIds);
    const music = await this.music(input, null);
    // 만드는 시점의 출석 규칙을 연결한다. 나중에 규칙을 바꿔도 이 일정에는 그대로 적용된다.
    const policy = await this.policy.findCurrentRow();
    const row = await this.prisma.event.create({
      data: {
        ...this.fields(input),
        targetScope: input.targetScope,
        venueId: input.venueId,
        policyId: policy.id,
        createdById: user.id,
        targetParts: { create: partIds.map((partId) => ({ partId })) },
        concertId: music.concertId,
        runThrough: music.runThrough,
        pieces: { create: music.pieceIds.map((pieceId) => ({ pieceId })) },
      },
      include,
    });
    return toDto(row);
  }

  async update(user: AuthUser, id: string, input: EventInput): Promise<EventDto> {
    const current = await this.find(id);
    this.assertManage(user, current);
    this.assertNotCanceled(current);
    const partIds = input.targetScope === 'PARTS' ? input.partIds : [];
    if (!canSave(user, targetOf(current), { targetScope: input.targetScope, partIds })) {
      throw forbidden('이 대상으로는 바꿀 수 없어요');
    }
    // 이미 쓰던 장소와 파트는 그 뒤에 비활성화, 비공개가 되었어도 그대로 둘 수 있다.
    if (input.venueId !== current.venueId) await this.assertVenue(input.venueId);
    const kept = new Set(targetOf(current).partIds);
    await this.assertParts(partIds.filter((partId) => !kept.has(partId)));
    const music = await this.music(input, current.concertId);
    const row = await this.prisma.event.update({
      where: { id },
      data: {
        ...this.fields(input),
        targetScope: input.targetScope,
        venueId: input.venueId,
        targetParts: { deleteMany: {}, create: partIds.map((partId) => ({ partId })) },
        concertId: music.concertId,
        runThrough: music.runThrough,
        pieces: { deleteMany: {}, create: music.pieceIds.map((pieceId) => ({ pieceId })) },
      },
      include,
    });
    return toDto(row);
  }

  /** 취소. 이미 취소한 일정이면 처음 취소한 시각을 그대로 둔다. */
  async cancel(user: AuthUser, id: string): Promise<EventDto> {
    const current = await this.find(id);
    this.assertManage(user, current);
    if (current.canceledAt) return toDto(current);
    const row = await this.prisma.event.update({
      where: { id },
      data: { canceledAt: new Date() },
      include,
    });
    return toDto(row);
  }

  /**
   * 일정에 저장할 연습곡. 이미 공연이 연결된 일정은 그 공연을 그대로 쓰고,
   * 아니면 준비 중인 공연을 쓴다. 공연이 없으면 곡 없이 저장한다.
   */
  private async music(input: EventInput, linkedConcertId: string | null) {
    const none = { concertId: null, runThrough: false, pieceIds: [] as string[] };
    if (input.type !== 'REHEARSAL') return none;
    const concert = linkedConcertId
      ? await this.concerts.get(linkedConcertId)
      : await this.concerts.current();
    if (!concert) {
      if (!input.runThrough) throw new BadRequestException('준비 중인 공연이 없어 곡을 고를 수 없어요');
      return none;
    }
    if (input.runThrough) return { concertId: concert.id, runThrough: true, pieceIds: [] };
    const known = new Set(concert.pieces.map((piece) => piece.id));
    if (!input.pieceIds.every((id) => known.has(id))) {
      throw new BadRequestException('공연에 없는 곡이 있어요. 새로고침한 뒤 다시 골라 주세요');
    }
    return { concertId: concert.id, runThrough: false, pieceIds: input.pieceIds };
  }

  private fields(input: EventInput) {
    return {
      title: input.title,
      type: input.type,
      startsAt: new Date(input.startsAt),
      endsAt: new Date(input.endsAt),
      memo: input.memo || null,
    };
  }

  private async find(id: string) {
    const row = await this.prisma.event.findUnique({ where: { id }, include });
    if (!row) throw new NotFoundException('일정을 찾을 수 없어요');
    return row;
  }

  private assertManage(user: AuthUser, row: EventRow) {
    if (!canManage(user, targetOf(row))) throw forbidden('이 일정을 고칠 수 없어요');
  }

  private assertNotCanceled(row: EventRow) {
    if (row.canceledAt) {
      throw new ConflictException({
        code: ApiErrorCode.EVENT_CANCELED,
        message: '취소한 일정은 고칠 수 없어요',
      });
    }
  }

  private async assertVenue(venueId: string) {
    const venue = await this.prisma.venue.findUnique({
      where: { id: venueId },
      select: { isActive: true },
    });
    if (!venue?.isActive) throw new BadRequestException('사용 중인 장소를 골라 주세요');
  }

  /** 새로 넣는 대상 파트는 있어야 하고 공개 중이어야 한다. */
  private async assertParts(partIds: string[]) {
    if (partIds.length === 0) return;
    const count = await this.prisma.part.count({ where: { id: { in: partIds }, isActive: true } });
    if (count !== partIds.length) {
      throw new BadRequestException('대상으로 고를 수 없는 파트가 있어요. 새로고침한 뒤 다시 골라 주세요');
    }
  }
}

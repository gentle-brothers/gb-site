import { randomUUIDv7 } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApiErrorCode,
  type ConcertDto,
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
    const partIds = this.assertCreate(user, input);
    await this.assertVenue(input.venueId);
    await this.assertParts(partIds);
    const concert = input.type === 'REHEARSAL' ? await this.concerts.current() : null;
    const policy = await this.policy.findCurrentRow();
    const { scalars, pieceIds } = this.createData(user, input, concert, policy.id);
    const row = await this.prisma.event.create({
      data: {
        ...scalars,
        targetParts: { create: partIds.map((partId) => ({ partId })) },
        pieces: { create: pieceIds.map((pieceId) => ({ pieceId })) },
      },
      include,
    });
    return toDto(row);
  }

  /** 연습 일괄 등록. 모두 검사한 뒤 한 트랜잭션으로 만든다. */
  async createMany(user: AuthUser, inputs: EventInput[]): Promise<EventDto[]> {
    const concert = await this.concerts.current();
    const policy = await this.policy.findCurrentRow();
    const venueIds = new Set<string>();
    const targets = new Set<string>();
    const data = [];
    for (const [index, input] of inputs.entries()) {
      try {
        const partIds = this.assertCreate(user, input);
        // 장소와 대상은 회차가 같이 쓰는 일이 많아 한 번씩만 확인한다.
        if (!venueIds.has(input.venueId)) await this.assertVenue(input.venueId);
        venueIds.add(input.venueId);
        const target = partIds.join();
        if (!targets.has(target)) await this.assertParts(partIds);
        targets.add(target);
        data.push({ id: randomUUIDv7(), partIds, ...this.createData(user, input, concert, policy.id) });
      } catch (error) {
        throw this.atSession(error, index, input);
      }
    }
    // 하나씩 만들면 DB 왕복이 많아 트랜잭션 제한 시간(5초)을 넘긴다. 표마다 한 번에 넣는다.
    await this.prisma.$transaction([
      this.prisma.event.createMany({ data: data.map(({ id, scalars }) => ({ id, ...scalars })) }),
      this.prisma.eventTargetPart.createMany({
        data: data.flatMap(({ id, partIds }) => partIds.map((partId) => ({ eventId: id, partId }))),
      }),
      this.prisma.eventPiece.createMany({
        data: data.flatMap(({ id, pieceIds }) => pieceIds.map((pieceId) => ({ eventId: id, pieceId }))),
      }),
    ]);
    const rows = await this.prisma.event.findMany({
      where: { id: { in: data.map(({ id }) => id) } },
      orderBy: { startsAt: 'asc' },
      include,
    });
    return rows.map(toDto);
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
    // 이미 공연이 연결된 일정은 그 공연을 그대로 쓰고, 아니면 준비 중인 공연을 쓴다.
    const concert =
      input.type !== 'REHEARSAL'
        ? null
        : current.concertId
          ? await this.concerts.get(current.concertId)
          : await this.concerts.current();
    const music = this.music(input, concert);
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

  /** 만들 수 있는지 확인하고 저장할 대상 파트를 돌려준다. */
  private assertCreate(user: AuthUser, input: EventInput): string[] {
    const partIds = input.targetScope === 'PARTS' ? input.partIds : [];
    if (!canCreate(user, { targetScope: input.targetScope, partIds })) {
      throw forbidden(
        input.targetScope === 'ALL'
          ? '전체 일정은 운영진만 만들 수 있어요'
          : '파트 일정은 내 파트를 포함해서 파트장, 악장, 수석, 부수석이 만들 수 있어요',
      );
    }
    return partIds;
  }

  /** 일정 행에 넣을 값과 연습곡. 대상 파트와 연습곡은 연결 표라 따로 넣는다. */
  private createData(
    user: AuthUser,
    input: EventInput,
    concert: ConcertDto | null,
    // 만드는 시점의 출석 규칙을 연결한다. 나중에 규칙을 바꿔도 이 일정에는 그대로 적용된다.
    policyId: string,
  ) {
    const { concertId, runThrough, pieceIds } = this.music(input, concert);
    const scalars = {
      ...this.fields(input),
      targetScope: input.targetScope,
      venueId: input.venueId,
      policyId,
      createdById: user.id,
      concertId,
      runThrough,
    };
    return { scalars, pieceIds };
  }

  /** 일정에 저장할 연습곡. 연습이 아니거나 공연이 없으면 곡 없이 저장한다. */
  private music(input: EventInput, concert: ConcertDto | null) {
    const none = { concertId: null, runThrough: false, pieceIds: [] as string[] };
    if (input.type !== 'REHEARSAL') return none;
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

  /** 일괄 등록에서 어느 회차가 문제인지 알 수 있게 날짜를 붙인다. */
  private atSession(error: unknown, index: number, input: EventInput) {
    if (!(error instanceof HttpException)) return error;
    const body = error.getResponse();
    const { code, message } =
      typeof body === 'string' ? { code: undefined, message: body } : (body as { code?: string; message: string });
    // 화면은 +09:00으로 보내므로 앞 10자가 한국 날짜다.
    const day = `${Number(input.startsAt.slice(5, 7))}월 ${Number(input.startsAt.slice(8, 10))}일`;
    return new HttpException(
      { code, message: `${day} 연습: ${message}`, details: { index } },
      error.getStatus(),
    );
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

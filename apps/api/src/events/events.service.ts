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
  type EventVenueRequest,
  PART_EVENT_TYPES,
  ApiErrorCode,
  type ConcertDto,
  type EventDetailDto,
  type EventDto,
  type EventFormOptions,
  type EventInput,
  type EventListPage,
  type EventListQuery,
  isEventTarget,
  memberWindow,
  partsLabel,
  type PartSection,
  recordsAttendance,
} from '@gentle-brothers/shared';
import { AttendancePolicyService } from '../attendance/attendance-policy.service.js';
import type { AuthUser } from '../common/current-user.decorator.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PartGroupsService } from '../members/part-groups.service.js';
import { ConcertsService, pieceOrderBy, toPieceDto } from '../scores/concerts.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  canCreate,
  attendanceViewScope,
  canManage,
  canSave,
  isAdmin,
  isStaff,
  leadingPartId,
  rehearsalOnly,
  targetMembersWhere,
} from './event-access.js';
import { VenuesService } from './venues.service.js';
import { AfterPartyService, withChatUrl } from './after-party.service.js';
import { AfterPartyNoticeService } from './after-party-notice.service.js';
import { countPartLeaders } from '../attendance/part-leaders.js';
import { AttendanceRemindersService } from '../attendance/attendance-reminders.service.js';
import { VoteNotificationsService } from './vote-notifications.service.js';

const include = {
  venue: { select: { id: true, name: true } },
  targetParts: { include: { part: { select: { id: true, name: true, sortOrder: true } } } },
  concert: { include: { pieces: { orderBy: pieceOrderBy } } },
  pieces: { select: { pieceId: true, segment: true }, orderBy: { position: 'asc' } },
  segmentParts: { select: { partId: true, segment: true } },
  afterParty: true,
} as const;

type EventRow = Prisma.EventGetPayload<{ include: typeof include }>;

const toDto = (row: EventRow): EventDto => ({
  id: row.id,
  title: row.title,
  type: row.type,
  targetScope: row.targetScope,
  countsAttendance: row.countsAttendance,
  startsAt: row.startsAt.toISOString(),
  endsAt: row.endsAt.toISOString(),
  venue: row.venue,
  parts: row.targetParts
    .map((t) => t.part)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(({ id, name }) => ({ id, name })),
  memo: row.memo ?? '',
  concert: row.concert
    ? { id: row.concert.id, name: row.concert.name, pieces: row.concert.pieces.map(toPieceDto) }
    : null,
  runThrough: row.runThrough,
  pieceIds: row.secondStartsAt ? [] : row.pieces.map((p) => p.pieceId),
  split: splitOf(row),
  afterParty: afterPartyOf(row),
});

const afterPartyOf = ({ afterParty: party }: EventRow): EventDto['afterParty'] =>
  party
    ? {
        startsAt: party.startsAt.toISOString(),
        chatUrl: party.chatUrl,
        place:
          party.placeName === null
            ? null
            : { name: party.placeName, address: party.address!, lat: party.lat!, lng: party.lng! },
      }
    : null;

const afterPartyData = ({ startsAt, place, chatUrl }: NonNullable<EventInput['afterParty']>) => ({
  startsAt: new Date(startsAt),
  chatUrl: chatUrl ?? null,
  placeName: place?.name ?? null,
  address: place?.address ?? null,
  lat: place?.lat ?? null,
  lng: place?.lng ?? null,
});

const splitOf = (row: EventRow): EventDto['split'] => {
  if (!row.secondStartsAt) return null;
  const segment = (no: number, runThrough: boolean) => ({
    partIds: row.segmentParts.filter((p) => p.segment === no).map((p) => p.partId),
    runThrough,
    pieceIds: row.pieces.filter((p) => p.segment === no).map((p) => p.pieceId),
  });
  return {
    secondStartsAt: row.secondStartsAt.toISOString(),
    first: segment(1, row.runThrough),
    second: segment(2, row.secondRunThrough),
  };
};

const segmentPartsOf = (input: EventInput) =>
  input.split
    ? [input.split.first, input.split.second].flatMap((segment, index) =>
        segment.partIds.map((partId) => ({ partId, segment: index + 1 })),
      )
    : [];

const targetOf = (row: EventRow) => ({
  targetScope: row.targetScope,
  partIds: row.targetParts.map((t) => t.partId),
});

const forbidden = (message: string) =>
  new ForbiddenException({ code: ApiErrorCode.EVENT_FORBIDDEN, message });

/** 일정 (ST-04). 출석 기록이 없는 일정만 삭제할 수 있다. */
@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: AttendancePolicyService,
    private readonly venues: VenuesService,
    private readonly partGroups: PartGroupsService,
    private readonly concerts: ConcertsService,
    private readonly notices: VoteNotificationsService,
    private readonly reminders: AttendanceRemindersService,
    private readonly parties: AfterPartyService,
    private readonly partyNotice: AfterPartyNoticeService,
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
        afterPartyLinks: [],
      };
    }
    const [venues, parts, groups, concert, afterPartyLinks] = await Promise.all([
      this.venues.options(),
      this.prisma.part.findMany({
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true, section: true, isActive: true },
      }),
      this.partGroups.options(),
      this.concerts.current(),
      this.parties.recentLinks(),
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
      afterPartyLinks,
    };
  }

  /**
   * 기간 안의 일정 (EVT-01). 신입에게는 연습만 보인다.
   * 대상이 아닌 일정도 보여 주고 isTarget으로 구분한다.
   */
  async list(user: AuthUser, query: EventListQuery): Promise<EventListPage> {
    const rows = await this.prisma.event.findMany({
      where: {
        startsAt: { lt: new Date(query.to) },
        endsAt: { gt: new Date(query.from) },
        ...(rehearsalOnly(user) ? { type: 'REHEARSAL' as const } : {}),
      },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      include: {
        ...include,
        votes: { where: { memberId: user.id }, select: { response: true } },
        attendances: { where: { memberId: user.id }, select: { status: true } },
      },
    });
    const page = rows.slice(0, query.limit);
    return {
      items: page.map((row) => ({
        id: row.id,
        title: row.title,
        type: row.type,
        startsAt: row.startsAt.toISOString(),
        endsAt: row.endsAt.toISOString(),
        venue: row.venue,
        split: row.secondStartsAt !== null,
        isTarget: isEventTarget({ type: row.type, ...targetOf(row) }, user),
        myVote: row.votes[0]?.response ?? null,
        myAttendance: row.attendances[0]?.status ?? null,
      })),
      nextCursor: rows.length > query.limit ? page.at(-1)!.id : null,
    };
  }

  /** 일정 상세 (EVT-02). 수정 화면도 쓴다. */
  async detail(user: AuthUser, id: string): Promise<EventDetailDto> {
    const row = await this.find(id);
    if (rehearsalOnly(user) && row.type !== 'REHEARSAL') {
      throw new ForbiddenException({
        code: ApiErrorCode.MEMBER_NOT_REGULAR,
        message: '정단원이 되면 볼 수 있어요',
      });
    }
    const dto = toDto(row);
    const manage = canManage(user, targetOf(row));
    const target = { type: row.type, ...targetOf(row) };
    const isTarget = isEventTarget(target, user);
    const members = targetMembersWhere(target);
    const [venue, myVote, myAttendance, total, responses, segmentInfo, rules] = await Promise.all([
      this.prisma.venue.findUniqueOrThrow({
        where: { id: row.venueId },
        select: { id: true, name: true, address: true, lat: true, lng: true, radiusM: true, isOneOff: true },
      }),
      this.prisma.vote.findUnique({
        where: { eventId_memberId: { eventId: id, memberId: user.id } },
        select: { response: true },
      }),
      this.prisma.attendance.findUnique({
        where: { eventId_memberId: { eventId: id, memberId: user.id } },
        select: { status: true, checkInAt: true, checkOutAt: true },
      }),
      this.prisma.member.count({ where: members }),
      this.prisma.vote.groupBy({
        by: ['response'],
        where: { eventId: id, member: members },
        _count: { _all: true },
      }),
      this.segmentInfo(user, dto, isTarget),
      this.prisma.attendancePolicy.findUniqueOrThrow({
        where: { id: row.policyId },
        select: { lateAfterMin: true, earlyLeaveBeforeMin: true },
      }),
    ]);
    const count = (response: string) => responses.find((r) => r.response === response)?._count._all ?? 0;
    const attend = count('ATTEND');
    const absent = count('ABSENT');
    const undecided = count('UNDECIDED');
    const afterPartyStatus = row.afterParty ? await this.parties.status(user, row, isTarget) : null;
    return {
      ...dto,
      // 오픈채팅방 링크는 참석으로 응답한 단원과 일정 담당에게만 내려준다.
      afterParty: withChatUrl(dto.afterParty, manage || (isTarget && afterPartyStatus?.myResponse === true)),
      venue,
      isTarget,
      myVote: myVote?.response ?? null,
      myAttendance: myAttendance?.status ?? null,
      myRecord: myAttendance
        ? {
            checkInAt: myAttendance.checkInAt?.toISOString() ?? null,
            checkOutAt: myAttendance.checkOutAt?.toISOString() ?? null,
          }
        : null,
      myRequest:
        myAttendance?.status === 'PENDING'
          ? { hasLeader: (await countPartLeaders(this.prisma, user)) > 0 }
          : null,
      rules,
      canManage: manage,
      voteNudge: await this.notices.status(user, row),
      afterPartyStatus,
      canViewAttendance:
        recordsAttendance(row) &&
        attendanceViewScope(user, { ...targetOf(row), createdById: row.createdById }) !== null,
      ...segmentInfo,
      votes: { attend, absent, undecided, none: Math.max(total - attend - absent - undecided, 0) },
    };
  }

  /** 1부·2부의 참석 대상 이름과 내 출석 기준 */
  private async segmentInfo(
    user: AuthUser,
    event: EventDto,
    isTarget: boolean,
  ): Promise<Pick<EventDetailDto, 'segmentLabels' | 'mine'>> {
    if (!event.split) return { segmentLabels: null, mine: null };
    const [parts, groups] = await Promise.all([
      this.prisma.part.findMany({ orderBy: { sortOrder: 'asc' }, select: { id: true, name: true } }),
      this.partGroups.options(),
    ]);
    const label = (partIds: string[]) =>
      partIds.length === 0 ? '전체' : partsLabel({ parts, groups }, partIds);
    const part = parts.find((p) => p.id === user.partId);
    return {
      segmentLabels: {
        first: label(event.split.first.partIds),
        second: label(event.split.second.partIds),
      },
      mine:
        isTarget && part ? { partName: part.name, window: memberWindow(event, part.id) } : null,
    };
  }

  /** 일정 화면에서 입력한 장소. 일정을 만들 수 있는 사람만, 목록에 남기기는 운영진만 */
  async createVenue(user: AuthUser, { keep, ...input }: EventVenueRequest): Promise<{ id: string }> {
    if (!isStaff(user) && leadingPartId(user) === null) throw forbidden('일정을 만들 수 있는 사람만 장소를 입력할 수 있어요');
    const venue = await this.venues.create(input, !(keep && isStaff(user)));
    return { id: venue.id };
  }

  async create(user: AuthUser, input: EventInput): Promise<EventDto> {
    const partIds = this.assertCreate(user, input);
    this.assertPartType(input);
    await this.assertVenue(input.venueId);
    await this.assertParts(partIds);
    await this.assertSegments(input, partIds, new Set(partIds));
    const concert = input.type === 'REHEARSAL' ? await this.concerts.current() : null;
    const policy = await this.policy.findCurrentRow();
    const { scalars, pieces, segmentParts } = this.createData(user, input, concert, policy.id);
    const row = await this.prisma.event.create({
      data: {
        ...scalars,
        targetParts: { create: partIds.map((partId) => ({ partId })) },
        pieces: { create: pieces },
        segmentParts: { create: segmentParts },
        ...(input.afterParty ? { afterParty: { create: afterPartyData(input.afterParty) } } : {}),
      },
      include,
    });
    await this.notices.created([row]);
    await this.reminders.created([row.id]);
    await this.partyNotice.sync(row.id, row.afterParty?.startsAt ?? null);
    return toDto(row);
  }

  /** 연습 일괄 등록. 모두 검사한 뒤 한 트랜잭션으로 만든다. */
  async createMany(user: AuthUser, inputs: EventInput[]): Promise<EventDto[]> {
    if (!isStaff(user)) throw forbidden('일괄 등록은 운영진만 할 수 있어요');
    const concert = await this.concerts.current();
    const policy = await this.policy.findCurrentRow();
    const venueIds = new Set<string>();
    const targets = new Set<string>();
    // 부별 참석 파트 확인에 쓰는 목록. 회차마다 다시 읽지 않는다.
    const activeParts = inputs.some((input) => input.split) ? await this.activePartIds() : [];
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
        await this.assertSegments(input, partIds, new Set(partIds), activeParts);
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
        data: data.flatMap(({ id, pieces }) => pieces.map((piece) => ({ eventId: id, ...piece }))),
      }),
      this.prisma.eventSegmentPart.createMany({
        data: data.flatMap(({ id, segmentParts }) =>
          segmentParts.map((part) => ({ eventId: id, ...part })),
        ),
      }),
    ]);
    const rows = await this.prisma.event.findMany({
      where: { id: { in: data.map(({ id }) => id) } },
      orderBy: { startsAt: 'asc' },
      include,
    });
    await this.notices.created(rows);
    await this.reminders.created(rows.map((r) => r.id));
    return rows.map(toDto);
  }

  async update(user: AuthUser, id: string, input: EventInput): Promise<EventDto> {
    const current = await this.find(id);
    this.assertManage(user, current);
    const partIds = input.targetScope === 'PARTS' ? input.partIds : [];
    if (!canSave(user, targetOf(current), { targetScope: input.targetScope, partIds })) {
      throw forbidden('이 대상으로는 바꿀 수 없어요');
    }
    // 제한을 두기 전에 만든 파트 공연, MT는 그대로 저장할 수 있다.
    if (input.type !== current.type || input.targetScope !== current.targetScope) this.assertPartType(input);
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
    const usedInSegments = current.segmentParts.map((p) => p.partId);
    await this.assertSegments(input, partIds, new Set([...partIds, ...usedInSegments]));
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
        secondRunThrough: music.secondRunThrough,
        pieces: { deleteMany: {}, create: music.pieces },
        segmentParts: { deleteMany: {}, create: segmentPartsOf(input) },
        // 뒤풀이를 고치면 받은 응답은 남고, 없애면 응답도 함께 지워진다.
        ...(input.afterParty
          ? { afterParty: { upsert: { create: afterPartyData(input.afterParty), update: afterPartyData(input.afterParty) } } }
          : current.afterParty
            ? { afterParty: { delete: true } }
            : {}),
      },
      include,
    });
    if (row.startsAt.getTime() !== current.startsAt.getTime() || row.endsAt.getTime() !== current.endsAt.getTime()) await this.notices.rescheduled(row);
    await this.reminders.updated(row.id);
    await this.partyNotice.sync(row.id, row.afterParty?.startsAt ?? null);
    return toDto(row);
  }

  /** 삭제. 출석 점수가 사라지지 않도록 출석 기록이 있으면 지우지 않는다. */
  async remove(user: AuthUser, id: string): Promise<void> {
    const current = await this.find(id);
    this.assertManage(user, current);
    await this.prisma.$transaction(async (tx) => {
      const count = await tx.attendance.count({ where: { eventId: id } });
      if (count > 0) {
        throw new ConflictException({
          code: ApiErrorCode.EVENT_HAS_ATTENDANCE,
          message: `출석 기록이 ${count}건 있어 삭제할 수 없어요`,
          details: { attendanceCount: count },
        });
      }
      // 대상 파트, 연습곡, 부별 파트는 일정과 함께 지워진다(cascade). 투표는 직접 지운다.
      await tx.vote.deleteMany({ where: { eventId: id } });
      await tx.event.delete({ where: { id } });
    });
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
    const { concertId, runThrough, secondRunThrough, pieces } = this.music(input, concert);
    const scalars = {
      ...this.fields(input),
      targetScope: input.targetScope,
      venueId: input.venueId,
      policyId,
      createdById: user.id,
      concertId,
      runThrough,
      secondRunThrough,
    };
    return { scalars, pieces, segmentParts: segmentPartsOf(input) };
  }

  /**
   * 일정에 저장할 연습곡. 연습이 아니거나 공연이 없으면 곡 없이 저장한다.
   * 1부·2부로 나누면 부마다, 아니면 segment 1 하나로 저장한다.
   */
  private music(input: EventInput, concert: ConcertDto | null) {
    const none = {
      concertId: null,
      runThrough: false,
      secondRunThrough: false,
      pieces: [] as { pieceId: string; segment: number; position: number }[],
    };
    if (input.type !== 'REHEARSAL') return none;
    const segments = input.split ? [input.split.first, input.split.second] : [input];
    if (!concert) {
      if (segments.some((s) => !s.runThrough)) {
        throw new BadRequestException('준비 중인 공연이 없어 곡을 고를 수 없어요');
      }
      return none;
    }
    const known = new Set(concert.pieces.map((piece) => piece.id));
    const pieces = segments.flatMap((segment, index) => {
      if (segment.runThrough) return [];
      if (!segment.pieceIds.every((id) => known.has(id))) {
        throw new BadRequestException('공연에 없는 곡이 있어요. 새로고침한 뒤 다시 골라 주세요');
      }
      return segment.pieceIds.map((pieceId, position) => ({ pieceId, segment: index + 1, position }));
    });
    return {
      concertId: concert.id,
      runThrough: segments[0]!.runThrough,
      secondRunThrough: segments[1]?.runThrough ?? false,
      pieces,
    };
  }

  /**
   * 1부·2부 참석 파트 검사. 부의 파트는 일정 대상 안이어야 하고,
   * 두 부를 모두 일부 파트로 정했다면 대상 파트가 어느 한 부에는 있어야 한다.
   * kept는 비공개여도 그대로 둘 수 있는 파트다.
   */
  private async assertSegments(
    input: EventInput,
    targetPartIds: string[],
    kept: Set<string>,
    activeParts?: string[],
  ) {
    if (!input.split) return;
    const { first, second } = input.split;
    const chosen = [...new Set([...first.partIds, ...second.partIds])];
    if (chosen.length === 0) return;
    if (input.targetScope === 'PARTS' && chosen.some((id) => !targetPartIds.includes(id))) {
      throw new BadRequestException('1부·2부의 참석 파트는 대상 파트 안에서 골라 주세요');
    }
    await this.assertParts(chosen.filter((id) => !kept.has(id)));
    // 한 부라도 전체가 참석하면 빠지는 파트가 없다.
    if (first.partIds.length === 0 || second.partIds.length === 0) return;
    const targets =
      input.targetScope === 'PARTS' ? targetPartIds : (activeParts ?? (await this.activePartIds()));
    if (targets.some((id) => !chosen.includes(id))) {
      throw new BadRequestException('1부에도 2부에도 참석하지 않는 파트가 있어요');
    }
  }

  private async activePartIds() {
    const parts = await this.prisma.part.findMany({ where: { isActive: true }, select: { id: true } });
    return parts.map((part) => part.id);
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
      // 연습과 파트 일정은 이 값과 관계없이 정해지므로 저장하지 않는다.
      countsAttendance: input.type !== 'REHEARSAL' && input.targetScope === 'ALL' && input.countsAttendance,
      startsAt: new Date(input.startsAt),
      endsAt: new Date(input.endsAt),
      secondStartsAt: input.split ? new Date(input.split.secondStartsAt) : null,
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

  private assertPartType({ type, targetScope }: EventInput) {
    if (targetScope === 'PARTS' && !PART_EVENT_TYPES.includes(type)) {
      throw new BadRequestException('파트 일정은 연습과 기타만 만들 수 있어요');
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

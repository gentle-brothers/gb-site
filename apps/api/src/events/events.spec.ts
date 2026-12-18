import { buildBulkTitle, eventBulkSchema, eventInputSchema, memberWindow, type EventInput } from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import { canCreate, canManage, canSave, leadingPartId } from './event-access.js';
import { EventsService } from './events.service.js';

const U = (n: number) => `0198f3a2-7b1c-7000-8000-0000000000${String(n).padStart(2, '0')}`;
const FLUTE = U(1);
const CELLO = U(2);
const VENUE = U(9);

const user = (over: Partial<AuthUser> = {}): AuthUser => ({
  id: U(50), role: 'MEMBER', status: 'ACTIVE', memberType: 'REGULAR', partId: FLUTE,
  isPartLeader: false, position: 'TUTTI', ...over,
});
const staff = user({ role: 'STAFF', partId: null });
const admin = user({ role: 'ADMIN', partId: null });
const principal = user({ position: 'PRINCIPAL' });
const all = { targetScope: 'ALL' as const, partIds: [] };
const parts = (...partIds: string[]) => ({ targetScope: 'PARTS' as const, partIds });

const input = (over: Partial<EventInput> = {}): EventInput => ({
  title: '연습', type: 'REHEARSAL', startsAt: '2026-12-19T14:00:00+09:00', endsAt: '2026-12-19T18:00:00+09:00',
  venueId: VENUE, targetScope: 'ALL', partIds: [], memo: '', runThrough: true, pieceIds: [], split: null, ...over,
});

describe('일정 입력 검증', () => {
  const ok = (over: object) => eventInputSchema.safeParse({ ...input(), ...over }).success;

  it('종료가 시작보다 빠르거나 같으면 거절한다', () => {
    expect(ok({ endsAt: '2026-12-19T13:00:00+09:00' })).toBe(false);
    expect(ok({ endsAt: '2026-12-19T14:00:00+09:00' })).toBe(false);
    expect(ok({})).toBe(true);
  });

  it('시간대가 없는 시각은 거절한다', () => {
    expect(ok({ startsAt: '2026-12-19T14:00:00' })).toBe(false);
  });

  it('파트 일정은 파트가 하나 이상 있어야 한다', () => {
    expect(ok({ targetScope: 'PARTS' })).toBe(false);
    expect(ok({ targetScope: 'PARTS', partIds: [FLUTE] })).toBe(true);
    expect(ok({ targetScope: 'PARTS', partIds: [FLUTE, FLUTE] })).toBe(false);
  });

  it('제목, 종류, 장소는 필수', () => {
    expect(ok({ title: ' ' })).toBe(false);
    expect(ok({ type: 'PARTY' })).toBe(false);
    expect(ok({ venueId: '' })).toBe(false);
  });
});

describe('일정 권한', () => {
  it('파트 담당: 파트장, 악장, 수석, 부수석 (정단원, 활동 중, 파트 있음)', () => {
    for (const position of ['CONCERTMASTER', 'PRINCIPAL', 'ASSISTANT_PRINCIPAL'] as const) {
      expect(leadingPartId(user({ position }))).toBe(FLUTE);
    }
    expect(leadingPartId(user({ isPartLeader: true }))).toBe(FLUTE);
    expect(leadingPartId(user())).toBeNull();
    expect(leadingPartId(user({ position: 'PRINCIPAL', status: 'ON_LEAVE' }))).toBeNull();
    expect(leadingPartId(user({ position: 'PRINCIPAL', memberType: 'NEW' }))).toBeNull();
    expect(leadingPartId(user({ position: 'PRINCIPAL', partId: null }))).toBeNull();
  });

  it('전체 일정은 운영진과 관리자만 만든다', () => {
    expect(canCreate(staff, all)).toBe(true);
    expect(canCreate(admin, all)).toBe(true);
    expect(canCreate(principal, all)).toBe(false);
  });

  it('파트 일정은 내 파트가 하나라도 들어가면 만든다. 운영진은 못 만들고 관리자는 만든다', () => {
    expect(canCreate(principal, parts(FLUTE, CELLO))).toBe(true);
    expect(canCreate(principal, parts(CELLO))).toBe(false);
    expect(canCreate(staff, parts(FLUTE))).toBe(false);
    expect(canCreate(admin, parts(CELLO))).toBe(true);
    expect(canCreate(user(), parts(FLUTE))).toBe(false);
    // 운영진이면서 수석이면 만들 수 있다.
    expect(canCreate(user({ role: 'STAFF', position: 'PRINCIPAL' }), parts(FLUTE))).toBe(true);
  });

  it('수정, 취소는 운영진 전부, 파트 담당은 자기 파트가 든 파트 일정', () => {
    expect(canManage(staff, all)).toBe(true);
    expect(canManage(staff, parts(CELLO))).toBe(true);
    expect(canManage(principal, parts(FLUTE, CELLO))).toBe(true);
    expect(canManage(principal, parts(CELLO))).toBe(false);
    expect(canManage(principal, all)).toBe(false);
  });

  it('저장할 대상: 담당은 자기 파트를 빼거나 전체로 바꿀 수 없고, 운영진은 전체 일정을 파트 일정으로 바꿀 수 없다', () => {
    expect(canSave(principal, parts(FLUTE), parts(CELLO))).toBe(false);
    expect(canSave(principal, parts(FLUTE), all)).toBe(false);
    expect(canSave(principal, parts(FLUTE), parts(FLUTE, CELLO))).toBe(true);
    expect(canSave(staff, parts(FLUTE), parts(CELLO))).toBe(true);
    expect(canSave(staff, all, parts(CELLO))).toBe(false);
  });
});

describe('EventsService', () => {
  const event = { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), createMany: vi.fn(), update: vi.fn(), delete: vi.fn() };
  const attendance = { count: vi.fn() };
  const vote = { deleteMany: vi.fn() };
  const eventTargetPart = { createMany: vi.fn() };
  const eventPiece = { createMany: vi.fn() };
  const eventSegmentPart = { createMany: vi.fn() };
  const venue = { findUnique: vi.fn() };
  const part = { count: vi.fn(), findMany: vi.fn() };
  const policy = { findCurrentRow: vi.fn() };
  const venues = { options: vi.fn(), create: vi.fn() };
  const groups = { options: vi.fn() };
  const concerts = { current: vi.fn(), get: vi.fn() };
  const transaction = vi.fn();
  const service = new EventsService(
    { event, venue, part, eventTargetPart, eventPiece, eventSegmentPart, attendance, vote, $transaction: transaction } as never, policy as never, venues as never, groups as never, concerts as any,
    { created: vi.fn(), rescheduled: vi.fn(), status: vi.fn() } as never,
    { created: vi.fn(), updated: vi.fn() } as never,
    { status: vi.fn(), recentLinks: vi.fn().mockResolvedValue([]) } as never,
    { sync: vi.fn() } as never,
  );

  const row = (over: Record<string, unknown> = {}) => ({
    id: 'e1', title: '연습', type: 'REHEARSAL', targetScope: 'ALL',
    startsAt: new Date('2026-12-19T05:00:00Z'), endsAt: new Date('2026-12-19T09:00:00Z'),
    venueId: VENUE, venue: { id: VENUE, name: '합주실' }, memo: null, targetParts: [],
    concertId: null, concert: null, runThrough: false, pieces: [],
    secondStartsAt: null, secondRunThrough: false, segmentParts: [], ...over,
  });
  const partRow = (...ids: string[]) =>
    row({ targetScope: 'PARTS', targetParts: ids.map((id, i) => ({ partId: id, part: { id, name: id, sortOrder: i } })) });

  beforeEach(() => {
    vi.resetAllMocks();
    venue.findUnique.mockResolvedValue({ isActive: true });
    part.count.mockImplementation(({ where }: { where: { id: { in: string[] } } }) => Promise.resolve(where.id.in.length));
    policy.findCurrentRow.mockResolvedValue({ id: 'policy-now' });
    transaction.mockImplementation((arg: Promise<unknown>[] | ((tx: unknown) => unknown)) =>
      typeof arg === 'function' ? arg({ attendance, vote, event }) : Promise.all(arg),
    );
  });

  it('만들 때 현재 규칙을 연결하고 UTC로 저장하며 파트를 펼쳐 저장한다', async () => {
    event.create.mockResolvedValue(partRow(FLUTE, CELLO));
    await service.create(principal, input({ targetScope: 'PARTS', partIds: [FLUTE, CELLO] }));
    const data = event.create.mock.calls[0]![0].data;
    expect(data.policyId).toBe('policy-now');
    expect(data.startsAt.toISOString()).toBe('2026-12-19T05:00:00.000Z');
    expect(data.targetParts).toEqual({ create: [{ partId: FLUTE }, { partId: CELLO }] });
    expect(data.createdById).toBe(principal.id);
  });

  it('전체 일정은 보낸 partIds를 무시한다', async () => {
    event.create.mockResolvedValue(row());
    await service.create(staff, input({ partIds: [FLUTE] }));
    expect(event.create.mock.calls[0]![0].data.targetParts).toEqual({ create: [] });
  });

  it('권한이 없으면 403 EVENT_FORBIDDEN이고 저장하지 않는다', async () => {
    const error = await service.create(staff, input({ targetScope: 'PARTS', partIds: [FLUTE] })).catch((e) => e);
    expect(error.getResponse()).toMatchObject({ code: 'EVENT_FORBIDDEN' });
    expect(event.create).not.toHaveBeenCalled();
  });

  it('파트 일정은 연습과 기타만 만들 수 있다', async () => {
    const input = { type: 'CONCERT', targetScope: 'PARTS', partIds: [FLUTE] } as never;
    await expect(service.create(principal as never, input)).rejects.toMatchObject({ status: 400 });
  });

  it('파트 담당은 일괄 등록을 못 한다', async () => {
    const own = { type: 'REHEARSAL', targetScope: 'PARTS', partIds: [FLUTE] } as never;
    await expect(service.createMany(principal as never, [own])).rejects.toMatchObject({ status: 403 });
  });

  it('일정에서 입력한 장소는 운영진이 남기기를 골라야만 목록에 남는다', async () => {
    venues.create.mockResolvedValue({ id: 'v9' });
    await service.createVenue(principal as never, { keep: true } as never);
    await service.createVenue(staff as never, { keep: true } as never);
    expect(venues.create.mock.calls.map((call) => call[1])).toEqual([true, false]);
    await expect(service.createVenue(user() as never, { keep: false } as never)).rejects.toMatchObject({ status: 403 });
  });

  it('비활성 장소, 비공개 파트는 400', async () => {
    venue.findUnique.mockResolvedValue({ isActive: false });
    await expect(service.create(staff, input())).rejects.toMatchObject({ status: 400 });
    venue.findUnique.mockResolvedValue({ isActive: true });
    part.count.mockResolvedValue(0);
    await expect(service.create(principal, input({ targetScope: 'PARTS', partIds: [FLUTE] }))).rejects.toMatchObject({ status: 400 });
    expect(event.create).not.toHaveBeenCalled();
  });

  it('수정은 규칙을 바꾸지 않고, 그대로 둔 장소와 파트는 다시 검사하지 않는다', async () => {
    event.findUnique.mockResolvedValue(partRow(FLUTE));
    event.update.mockResolvedValue(partRow(FLUTE, CELLO));
    venue.findUnique.mockResolvedValue({ isActive: false });
    await service.update(principal, 'e1', input({ targetScope: 'PARTS', partIds: [FLUTE, CELLO] }));
    expect(venue.findUnique).not.toHaveBeenCalled();
    expect(part.count.mock.calls[0]![0].where.id.in).toEqual([CELLO]);
    expect(event.update.mock.calls[0]![0].data).not.toHaveProperty('policyId');
    expect(policy.findCurrentRow).not.toHaveBeenCalled();
  });

  it('삭제는 투표와 일정을 지우고, 담당이 아니면 403', async () => {
    event.findUnique.mockResolvedValue(row());
    await expect(service.remove(principal, 'e1')).rejects.toMatchObject({ status: 403 });
    expect(event.delete).not.toHaveBeenCalled();
    attendance.count.mockResolvedValue(0);
    await service.remove(staff, 'e1');
    expect(vote.deleteMany).toHaveBeenCalledWith({ where: { eventId: 'e1' } });
    expect(event.delete).toHaveBeenCalledWith({ where: { id: 'e1' } });
  });

  it('출석 기록이 있으면 409 EVENT_HAS_ATTENDANCE로 아무것도 지우지 않는다', async () => {
    event.findUnique.mockResolvedValue(row());
    attendance.count.mockResolvedValue(3);
    const error = await service.remove(staff, 'e1').catch((e) => e);
    expect(error.getResponse()).toMatchObject({ code: 'EVENT_HAS_ATTENDANCE', details: { attendanceCount: 3 } });
    expect(vote.deleteMany).not.toHaveBeenCalled();
    expect(event.delete).not.toHaveBeenCalled();
  });

  const listQuery = { from: '2026-12-01T00:00:00+09:00', to: '2027-01-01T00:00:00+09:00', limit: 1 };

  it('목록: 기간이 겹치는 일정에 내 상태를 붙이고, 더 있으면 다음 커서를 준다', async () => {
    const mine = { votes: [{ response: 'ATTEND' }], attendances: [] };
    event.findMany.mockResolvedValue([{ ...row(), id: 'e1', ...mine }, { ...row(), id: 'e2', ...mine }]);
    const page = await service.list(user(), listQuery);
    expect(page.nextCursor).toBe('e1');
    expect(page.items).toEqual([
      expect.objectContaining({ id: 'e1', isTarget: expect.any(Boolean), myVote: 'ATTEND', myAttendance: null }),
    ]);
    const query = event.findMany.mock.calls[0]![0];
    expect(query.where).toEqual({ startsAt: { lt: new Date(listQuery.to) }, endsAt: { gt: new Date(listQuery.from) } });
    expect(query.include.votes.where).toEqual({ memberId: U(50) });
  });

  it('신입은 연습만: 목록을 거르고, 다른 종류의 상세는 403', async () => {
    event.findMany.mockResolvedValue([]);
    await service.list(user({ memberType: 'NEW' }), listQuery);
    expect(event.findMany.mock.calls[0]![0].where.type).toBe('REHEARSAL');
    event.findUnique.mockResolvedValue({ ...row(), type: 'MT' });
    const error = await service.detail(user({ memberType: 'NEW' }), 'e1').catch((e) => e);
    expect(error.getResponse()).toMatchObject({ code: 'MEMBER_NOT_REGULAR' });
  });

  it('선택지: 권한이 없으면 비어 있고, 담당에게는 내 파트를 알려 준다', async () => {
    await expect(service.formOptions(user())).resolves.toMatchObject({ canCreateAll: false, canCreateParts: false, venues: [] });
    expect(venues.options).not.toHaveBeenCalled();
    venues.options.mockResolvedValue([]);
    groups.options.mockResolvedValue([]);
    part.findMany.mockResolvedValue([{ id: FLUTE, name: '플루트', section: 'WOODWIND', isActive: true }]);
    await expect(service.formOptions(principal)).resolves.toMatchObject({
      canCreateAll: false, canCreateParts: true, requiredPart: { id: FLUTE, name: '플루트' },
    });
  });

  const concert = { id: 'c1', name: '제31회', pieces: [{ id: 'p1', title: '교향곡', composer: '', half: 1 }] };

  it('연습 런쓰루는 준비 중인 공연을 연결하고 곡은 복사하지 않는다', async () => {
    concerts.current.mockResolvedValue(concert);
    event.create.mockResolvedValue(row());
    await service.create(staff, input());
    expect(event.create.mock.calls[0]![0].data).toMatchObject({ concertId: 'c1', runThrough: true, pieces: { create: [] } });
  });

  it('공연이 없으면 곡 없이 저장하고, 연습이 아니면 곡을 저장하지 않는다', async () => {
    concerts.current.mockResolvedValue(null);
    event.create.mockResolvedValue(row());
    await service.create(staff, input());
    expect(event.create.mock.calls[0]![0].data).toMatchObject({ concertId: null, runThrough: false });
    concerts.current.mockResolvedValue(concert);
    await service.create(staff, input({ type: 'MT', pieceIds: ['p1'], runThrough: false }));
    expect(event.create.mock.calls[1]![0].data).toMatchObject({ concertId: null, runThrough: false, pieces: { create: [] } });
  });

  it('고른 곡은 공연의 곡이어야 한다', async () => {
    concerts.current.mockResolvedValue(concert);
    await expect(service.create(staff, input({ runThrough: false, pieceIds: ['other'] }))).rejects.toMatchObject({ status: 400 });
    expect(event.create).not.toHaveBeenCalled();
  });

  it('수정은 일정에 연결된 공연을 그대로 쓴다', async () => {
    event.findUnique.mockResolvedValue(row({ concertId: 'c0' }));
    event.update.mockResolvedValue(row());
    concerts.get.mockResolvedValue({ ...concert, id: 'c0' });
    await service.update(staff, 'e1', input({ runThrough: false, pieceIds: ['p1'] }));
    expect(concerts.current).not.toHaveBeenCalled();
    expect(event.update.mock.calls[0]![0].data).toMatchObject({ concertId: 'c0', runThrough: false });
  });

  it('고른 곡은 담은 순서대로 position을 매겨 저장한다', async () => {
    event.findUnique.mockResolvedValue(row({ concertId: 'c0' }));
    event.update.mockResolvedValue(row());
    concerts.get.mockResolvedValue({
      ...concert,
      id: 'c0',
      pieces: [
        { id: 'p1', title: 'a', composer: '', half: 1 },
        { id: 'p2', title: 'b', composer: '', half: 2 },
        { id: 'p3', title: 'c', composer: '', half: 2 },
      ],
    });
    await service.update(staff, 'e1', input({ runThrough: false, pieceIds: ['p3', 'p1', 'p2'] }));
    expect(event.update.mock.calls[0]![0].data.pieces.create).toEqual([
      { pieceId: 'p3', segment: 1, position: 0 },
      { pieceId: 'p1', segment: 1, position: 1 },
      { pieceId: 'p2', segment: 1, position: 2 },
    ]);
  });

  it('일괄 등록은 연습만, 1개 이상', () => {
    expect(eventBulkSchema.safeParse({ events: [input()] }).success).toBe(true);
    expect(eventBulkSchema.safeParse({ events: [] }).success).toBe(false);
    expect(eventBulkSchema.safeParse({ events: [input({ type: 'MT' })] }).success).toBe(false);
  });

  it('제목 규칙: 순번, 날짜, 직접 입력', () => {
    const values = { seq: 5, date: '2027-01-05', text: '' };
    expect(buildBulkTitle('정기연습 {순번}회차 {직접 입력}', values)).toBe('정기연습 5회차');
    expect(buildBulkTitle('{날짜} {직접 입력} 연습', { ...values, text: ' 현악 ' })).toBe('1/5 현악 연습');
  });

  it('일괄 등록은 표마다 한 번에 넣고 한 트랜잭션으로 만든다', async () => {
    concerts.current.mockResolvedValue(concert);
    event.findMany.mockResolvedValue([row(), row()]);
    const made = await service.createMany(staff, [
      input({ targetScope: 'PARTS', partIds: [FLUTE] }),
      input({ runThrough: false, pieceIds: ['p1'] }),
    ]).catch((e) => e);
    // 운영진은 파트 일정을 만들지 않으므로 관리자로 확인한다.
    expect(made.status).toBe(403);
    await service.createMany(admin, [input({ targetScope: 'PARTS', partIds: [FLUTE] }), input({ runThrough: false, pieceIds: ['p1'] })]);
    expect(transaction).toHaveBeenCalledTimes(1);
    const events = event.createMany.mock.calls[0]![0].data;
    expect(events).toHaveLength(2);
    expect(events[0].id).not.toBe(events[1].id);
    expect(eventTargetPart.createMany.mock.calls[0]![0].data).toEqual([{ eventId: events[0].id, partId: FLUTE }]);
    expect(eventPiece.createMany.mock.calls[0]![0].data).toEqual([{ eventId: events[1].id, pieceId: 'p1', segment: 1, position: 0 }]);
    expect(venue.findUnique).toHaveBeenCalledTimes(1);
  });

  it('한 회차라도 잘못되면 아무것도 만들지 않고 어느 회차인지 알려 준다', async () => {
    concerts.current.mockResolvedValue(concert);
    const error = await service
      .createMany(staff, [input(), input({ startsAt: '2027-01-12T14:00:00+09:00', runThrough: false, pieceIds: ['other'] })])
      .catch((e) => e);
    expect(error.getStatus()).toBe(400);
    expect(error.getResponse()).toMatchObject({ message: expect.stringContaining('1월 12일 연습'), details: { index: 1 } });
    expect(event.createMany).not.toHaveBeenCalled();
    await expect(service.createMany(principal, [input()])).rejects.toMatchObject({ status: 403 });
  });

  const split = (first: string[], second: string[], over: object = {}) => ({
    secondStartsAt: '2026-12-19T15:30:00+09:00',
    first: { partIds: first, runThrough: true, pieceIds: [] as string[] },
    second: { partIds: second, runThrough: true, pieceIds: [] as string[] },
    ...over,
  });

  it('1부·2부: 2부 시각, 부별 파트와 연습곡을 나눠 저장한다', async () => {
    concerts.current.mockResolvedValue(concert);
    event.create.mockResolvedValue(row());
    const value = split([FLUTE], []);
    value.first = { partIds: [FLUTE], runThrough: false, pieceIds: ['p1'] };
    await service.create(staff, input({ split: value }));
    expect(event.create.mock.calls[0]![0].data).toMatchObject({
      secondStartsAt: new Date('2026-12-19T06:30:00Z'),
      runThrough: false,
      secondRunThrough: true,
      pieces: { create: [{ pieceId: 'p1', segment: 1 }] },
      segmentParts: { create: [{ partId: FLUTE, segment: 1 }] },
    });
  });

  it('1부·2부: 대상 파트가 어느 부에도 없거나 대상 밖 파트면 400', async () => {
    part.findMany.mockResolvedValue([{ id: FLUTE }, { id: CELLO }]);
    await expect(service.create(staff, input({ split: split([FLUTE], [FLUTE]) }))).rejects.toMatchObject({ status: 400 });
    await expect(
      service.create(admin, input({ targetScope: 'PARTS', partIds: [FLUTE], split: split([CELLO], []) })),
    ).rejects.toMatchObject({ status: 400 });
    expect(event.create).not.toHaveBeenCalled();
  });

  it('2부 시작은 시작과 종료 사이, 연습만 나눌 수 있다', () => {
    const ok = (over: object) => eventInputSchema.safeParse({ ...input(), split: split([], []), ...over }).success;
    expect(ok({})).toBe(true);
    expect(ok({ split: split([], [], { secondStartsAt: '2026-12-19T18:00:00+09:00' }) })).toBe(false);
    expect(ok({ type: 'MT' })).toBe(false);
  });
});

describe('단원의 출석 기준 시각', () => {
  const [start, second, end] = ['18:00', '19:30', '21:00'].map((t) => `2027-01-12T${t}:00+09:00`) as [string, string, string];
  const event = (first: string[], last: string[]) => ({
    startsAt: start, endsAt: end, split: { secondStartsAt: second, first: { partIds: first }, second: { partIds: last } },
  });

  it('1부 현악 파트연습이면 관악은 2부 시작부터', () => {
    expect(memberWindow(event([CELLO], []), FLUTE)).toEqual({ startsAt: second, endsAt: end });
    expect(memberWindow(event([CELLO], []), CELLO)).toEqual({ startsAt: start, endsAt: end });
  });

  it('2부 현악 파트연습이면 관악은 2부 시작까지', () => {
    expect(memberWindow(event([], [CELLO]), FLUTE)).toEqual({ startsAt: start, endsAt: second });
  });

  it('나누지 않았거나 파트가 없으면 전체, 어느 부에도 없으면 null', () => {
    expect(memberWindow({ startsAt: start, endsAt: end, split: null }, FLUTE)).toEqual({ startsAt: start, endsAt: end });
    expect(memberWindow(event([CELLO], [CELLO]), null)).toEqual({ startsAt: start, endsAt: end });
    expect(memberWindow(event([CELLO], [CELLO]), FLUTE)).toBeNull();
  });
});

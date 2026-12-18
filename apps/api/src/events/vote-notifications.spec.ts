import { VoteNotificationsService } from './vote-notifications.service.js';

const HOUR = 3600_000;
const user = (over: object = {}) =>
  ({ id: 'u', role: 'MEMBER', status: 'ACTIVE', memberType: 'REGULAR', partId: 'p', isPartLeader: true, position: 'TUTTI', ...over }) as never;
const event = (over: object = {}) => ({
  id: 'e', title: '정기연습', type: 'REHEARSAL' as const, targetScope: 'ALL' as const, targetParts: [], createdById: 'other',
  startsAt: new Date(Date.now() + 48 * HOUR), endsAt: new Date(Date.now() + 51 * HOUR), ...over,
});

describe('참석 투표 알림', () => {
  const prisma = {
    event: { findUnique: vi.fn(), findMany: vi.fn() },
    member: { findMany: vi.fn() },
    notificationJob: {
      findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), updateMany: vi.fn(), createMany: vi.fn(), update: vi.fn(),
    },
  };
  const queue = { register: vi.fn(), scheduleNew: vi.fn(), schedule: vi.fn(), cancelForEvent: vi.fn() };
  const runner = { deliver: vi.fn(), runDue: vi.fn().mockResolvedValue({ done: 0, canceled: 0, failed: 0 }) };
  const push = { isConfigured: vi.fn() };
  const service = new VoteNotificationsService(prisma as never, queue as never, runner as never, push as never);

  beforeEach(() => {
    vi.resetAllMocks();
    push.isConfigured.mockReturnValue(true);
    prisma.event.findUnique.mockResolvedValue(event());
    prisma.member.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);
    prisma.notificationJob.updateMany.mockResolvedValue({ count: 0 });
    prisma.notificationJob.createMany.mockResolvedValue({ count: 1 });
    prisma.notificationJob.findUniqueOrThrow.mockResolvedValue({ id: 'j', runAt: new Date() });
    runner.deliver.mockResolvedValue([
      { memberId: 'a', result: 'sent' }, { memberId: 'a', result: 'sent' }, { memberId: 'b', result: 'failed' },
    ]);
  });

  it('지난 시점의 사전 알림은 빼고, 일괄 등록은 등록 알림을 하나만 예약한다', async () => {
    await service.created([event(), event({ id: 'f', startsAt: new Date(Date.now() + 240 * HOUR) })]);
    const jobs = queue.scheduleNew.mock.calls[0]![0] as { dedupeKey: string }[];
    expect(jobs.map((j) => j.dedupeKey)).toEqual([
      'EVENT_CREATED:e', 'VOTE_REMINDER:e:1d', 'VOTE_REMINDER:f:3d', 'VOTE_REMINDER:f:1d',
    ]);
    expect(jobs[0]).not.toHaveProperty('eventId');
  });

  it('일정을 만들면 스케줄러를 기다리지 않고 바로 등록 알림을 처리한다', async () => {
    await service.created([event()]);
    expect(queue.scheduleNew).toHaveBeenCalledBefore(runner.runDue);
    expect(runner.runDue).toHaveBeenCalledTimes(1);
  });

  it('바로 보내다 실패해도 일정 만들기는 성공으로 둔다', async () => {
    runner.runDue.mockRejectedValueOnce(new Error('push down'));
    await expect(service.created([event()])).resolves.toBeUndefined();
  });

  it('지난 일정만 있으면 아무것도 보내지 않는다', async () => {
    await service.created([event({ startsAt: new Date(Date.now() - HOUR) })]);
    expect(runner.runDue).not.toHaveBeenCalled();
  });

  it('종일 일정의 사전 알림은 0시가 아니라 9시에 보낸다', async () => {
    await service.created([event({ startsAt: new Date('2099-01-12T00:00:00+09:00'), endsAt: new Date('2099-01-13T23:59:00+09:00') })]);
    const jobs = queue.scheduleNew.mock.calls[0]![0] as { runAt: Date }[];
    expect(jobs[1]!.runAt).toEqual(new Date('2099-01-09T09:00:00+09:00'));
  });

  it('미투표자에게만 보내고, 알림이 간 단원 수를 돌려준다', async () => {
    const result = await service.nudge(user({ role: 'STAFF' }), 'e');
    expect(result).toMatchObject({ total: 2, reached: 1 });
    expect(prisma.member.findMany.mock.calls[0]![0].where).toMatchObject({ votes: { none: { eventId: 'e' } } });
  });

  it('운영진이 아니면 403이고, 파트 일정을 만든 담당은 보낼 수 있다', async () => {
    await expect(service.nudge(user(), 'e')).rejects.toMatchObject({ status: 403 });
    prisma.event.findUnique.mockResolvedValue(event({ targetScope: 'PARTS', createdById: 'u' }));
    await expect(service.nudge(user(), 'e')).resolves.toMatchObject({ total: 2 });
    await expect(service.nudge(user({ id: 'x' }), 'e')).rejects.toMatchObject({ status: 403 });
  });

  it('1시간 안에 다시 보내면 429, 시작한 일정은 422다', async () => {
    prisma.notificationJob.createMany.mockResolvedValue({ count: 0 });
    await expect(service.nudge(user({ role: 'STAFF' }), 'e')).rejects.toMatchObject({ status: 429 });
    prisma.event.findUnique.mockResolvedValue(event({ startsAt: new Date(Date.now() - HOUR) }));
    await expect(service.nudge(user({ role: 'STAFF' }), 'e')).rejects.toMatchObject({ status: 422 });
    expect(runner.deliver).not.toHaveBeenCalled();
  });

  it('뒤풀이 알림은 모임 대상 중 미응답자에게 따로 보낸다', async () => {
    prisma.event.findUnique.mockResolvedValue({ ...event(), afterParty: { startsAt: new Date(Date.now() + 3600_000) } });
    push.isConfigured.mockReturnValue(true);
    runner.deliver.mockResolvedValue([{ memberId: 'a', result: 'sent' }]);
    await expect(service.partyNudge(user({ role: 'STAFF' }), 'e')).resolves.toMatchObject({ total: 2, reached: 1 });
    expect(prisma.member.findMany.mock.calls[0]![0].where.afterPartyResponses).toEqual({ none: { eventId: expect.any(String) } });
    expect(prisma.notificationJob.createMany.mock.calls[0]![0].data[0].dedupeKey).toMatch(/^AFTER_PARTY_NUDGE:/);
  });
});

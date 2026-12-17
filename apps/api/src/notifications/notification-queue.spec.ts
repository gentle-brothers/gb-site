import { NotificationQueue } from './notification-queue.js';
import { NotificationRunner } from './notification-runner.js';

const NOW = new Date('2027-01-12T09:00:00Z');

/** 작업 한 건을 메모리에 두고 상태 조건까지 흉내 낸다. */
function setup() {
  let job: any = null;
  const matches = (where: any) =>
    job &&
    (where.id === undefined || where.id === job.id) &&
    (where.status === undefined || where.status === job.status) &&
    (where.lockedAt === undefined || where.lockedAt?.getTime() === job.lockedAt?.getTime());
  const prisma = {
    notificationJob: {
      findUnique: vi.fn(async () => job && { ...job }),
      findMany: vi.fn(async () => (job?.status === 'PENDING' && job.runAt <= NOW ? [{ ...job }] : [])),
      upsert: vi.fn(async ({ create, update }: any) => {
        job = job ? { ...job, ...update } : { id: 'j', status: 'PENDING', attempts: 0, lockedAt: null, ...create };
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        if (!matches(where)) return { count: 0 };
        const { attempts, ...rest } = data;
        job = { ...job, ...rest, attempts: job.attempts + (attempts?.increment ?? 0) };
        return { count: 1 };
      }),
    },
    member: { findMany: vi.fn(async () => [{ id: 'm1', partId: 'p', status: 'ACTIVE', memberType: 'REGULAR' }]) },
    event: { findUnique: vi.fn() },
    pushSubscription: {
      findMany: vi.fn(async ({ where }: any) => [{ id: 's1' }, { id: 's2' }].filter((s) => !where.id.notIn.includes(s.id))),
    },
  };
  const push = { isConfigured: vi.fn(() => true), send: vi.fn(async (_s: any, _m: any) => 'sent') };
  const queue = new NotificationQueue(prisma as never);
  const runner = new NotificationRunner(prisma as never, queue, push as never);
  const handler = vi.fn(async () => ({ memberIds: ['m1'], message: { title: 't', body: 'b', url: '/' } }) as never);
  queue.register('VOTE_REMINDER', handler);
  const schedule = (runAt = NOW) => queue.schedule({ type: 'VOTE_REMINDER', runAt, dedupeKey: 'k' });
  return { prisma, push, queue, runner, handler, schedule, job: () => job };
}

describe('알림 작업 큐', () => {
  it('두 번 실행해도 알림은 한 번만 간다', async () => {
    const { runner, push, schedule, job } = setup();
    await schedule();
    await Promise.all([runner.runDue(NOW), runner.runDue(NOW)]);
    await runner.runDue(NOW);
    expect(push.send).toHaveBeenCalledTimes(2); // 기기 두 대에 한 번씩
    expect(push.send.mock.calls[0]![1]).toMatchObject({ tag: 'k' });
    expect(job().status).toBe('DONE');
  });

  it('실패한 기기에만 다시 보내고, 세 번 실패하면 그만둔다', async () => {
    const { runner, push, schedule, job } = setup();
    push.send.mockImplementation(async (s: any) => (s.id === 's1' ? 'sent' : 'failed'));
    await schedule();
    await runner.runDue(NOW);
    expect(job()).toMatchObject({ status: 'PENDING', attempts: 1, payload: { delivered: ['s1'] } });
    await runner.runDue(NOW);
    await runner.runDue(NOW);
    expect(job()).toMatchObject({ status: 'FAILED', attempts: 3 });
    expect(push.send.mock.calls.map((c: any) => c[0].id)).toEqual(['s1', 's2', 's2', 's2']);
  });

  it('보낼 이유가 없어졌으면 취소하고, VAPID 키가 없으면 작업을 그대로 둔다', async () => {
    const { runner, push, handler, schedule, job } = setup();
    await schedule();
    push.isConfigured.mockReturnValue(false);
    await runner.runDue(NOW);
    expect(job().status).toBe('PENDING');
    push.isConfigured.mockReturnValue(true);
    handler.mockResolvedValue(null as never);
    await runner.runDue(NOW);
    expect(job().status).toBe('CANCELED');
    expect(push.send).not.toHaveBeenCalled();
  });

  it('같은 시각으로 다시 예약하면 그대로 두고, 시각이 바뀌면 다시 보낸다', async () => {
    const { runner, push, schedule } = setup();
    await schedule();
    await runner.runDue(NOW);
    await schedule();
    await runner.runDue(NOW);
    expect(push.send).toHaveBeenCalledTimes(2);
    await schedule(new Date(NOW.getTime() - 60_000));
    await runner.runDue(NOW);
    expect(push.send).toHaveBeenCalledTimes(4);
  });

  it('휴단 단원과 대상이 아닌 단원에게는 보내지 않는다', async () => {
    const { prisma, runner, queue } = setup();
    prisma.event.findUnique.mockResolvedValue({
      type: 'REHEARSAL', targetScope: 'PARTS', targetParts: [{ partId: 'other' }], segmentParts: [],
      startsAt: NOW, endsAt: NOW, secondStartsAt: null,
    });
    await queue.schedule({ type: 'VOTE_REMINDER', runAt: NOW, dedupeKey: 'k', eventId: 'e' });
    await runner.runDue(NOW);
    expect(prisma.member.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ['m1'] }, mergedIntoId: null, status: { in: ['ACTIVE'] } } }),
    );
    expect(prisma.pushSubscription.findMany).toHaveBeenCalledWith({ where: { memberId: { in: [] }, id: { notIn: [] } } });
  });
});

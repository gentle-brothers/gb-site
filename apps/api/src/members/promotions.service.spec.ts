import { PromotionsService } from './promotions.service.js';

describe('정단원 전환 제안', () => {
  const prisma = {
    member: { findFirst: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
    attendancePolicy: { findFirst: vi.fn() },
    $transaction: vi.fn((work: (tx: unknown) => unknown) => work(prisma)),
  };
  const queue = { register: vi.fn(), schedule: vi.fn() };
  const activity = { countPromotionAttendance: vi.fn(), promotionDates: vi.fn() };
  const service = new PromotionsService(prisma as never, queue as never, activity as never);

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.member.findFirst.mockResolvedValue({ id: 'm' });
    prisma.member.updateMany.mockResolvedValue({ count: 1 });
    prisma.attendancePolicy.findFirst.mockResolvedValue({ promotionAttendCount: 3 });
  });

  it('조건을 채우면 한 번 제안하고, 모자라거나 이미 제안했으면 알리지 않는다', async () => {
    activity.countPromotionAttendance.mockResolvedValueOnce(2);
    await service.check('m');
    expect(queue.schedule).not.toHaveBeenCalled();
    activity.countPromotionAttendance.mockResolvedValue(3);
    prisma.member.updateMany.mockResolvedValueOnce({ count: 0 });
    await service.check('m');
    expect(queue.schedule).not.toHaveBeenCalled();
    await service.check('m');
    expect(queue.schedule.mock.calls[0]![0]).toMatchObject({ dedupeKey: 'PROMOTION_SUGGESTED:m' });
    expect(prisma.member.updateMany.mock.calls[0]![0].data).not.toHaveProperty('memberType');
  });

  it('목록은 지금도 조건을 채우는 단원만 제안과 보류로 나눈다', async () => {
    const row = (id: string, deferred: Date | null) => ({ id, name: id, part: null, promotionDeferredAt: deferred });
    prisma.member.findMany.mockResolvedValue([row('a', null), row('b', new Date()), row('c', null)]);
    const dates = [1, 2, 3].map((d) => ({ date: `2027-01-0${d}`, legacy: false }));
    activity.promotionDates.mockImplementation((id: string) => Promise.resolve(id === 'c' ? [] : dates));
    const result = await service.list();
    expect([result.suggested.map((i) => i.id), result.deferred.map((i) => i.id)]).toEqual([['a'], ['b']]);
  });

  it('이미 처리한 제안은 409다', async () => {
    prisma.member.findFirst.mockResolvedValue(null);
    await expect(service.approve('m', 'staff')).rejects.toMatchObject({ status: 409 });
  });
});

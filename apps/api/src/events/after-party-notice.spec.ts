import { AfterPartyNoticeService } from './after-party-notice.service.js';

describe('뒤풀이 시작 알림', () => {
  const prisma = { event: { findUnique: vi.fn() }, member: { findMany: vi.fn() } };
  const queue = { register: vi.fn(), schedule: vi.fn(), cancelForEvent: vi.fn() };
  const service = new AfterPartyNoticeService(prisma as never, queue as never);
  const startsAt = new Date(Date.now() + 3600_000);
  const event = (chatUrl: string | null) => ({
    id: 'e1', type: 'REHEARSAL', targetScope: 'ALL', targetParts: [],
    afterParty: { startsAt, chatUrl, placeName: '을지로 골뱅이 본점' },
  });
  const plan = () => {
    service.onModuleInit();
    return queue.register.mock.calls[0]![1]({ eventId: 'e1' });
  };

  beforeEach(() => vi.resetAllMocks());

  it('시작 시각에 맞춰 예약하고, 뒤풀이를 없애면 취소한다', async () => {
    await service.sync('e1', startsAt);
    expect(queue.schedule).toHaveBeenCalledWith({ type: 'AFTER_PARTY_START', runAt: startsAt, dedupeKey: 'AFTER_PARTY_START:e1', eventId: 'e1' });
    await service.sync('e1', null);
    expect(queue.cancelForEvent).toHaveBeenCalledWith('e1', ['AFTER_PARTY_START']);
    queue.schedule.mockClear();
    await service.sync('e1', new Date(Date.now() - 1000));
    expect(queue.schedule).not.toHaveBeenCalled();
  });

  it('참석으로 응답한 대상 단원에게 오픈채팅방 주소와 함께 보낸다', async () => {
    prisma.event.findUnique.mockResolvedValue(event('https://open.kakao.com/o/abc'));
    prisma.member.findMany.mockResolvedValue([{ id: 'a' }]);
    const result = await plan();
    expect(prisma.member.findMany.mock.calls[0]![0].where.afterPartyResponses).toEqual({ some: { eventId: 'e1', attending: true } });
    expect(result).toMatchObject({ memberIds: ['a'], message: { title: '뒤풀이가 시작돼요', chatUrl: 'https://open.kakao.com/o/abc', url: '/schedule/e1' } });
  });

  it('링크가 없으면 보내지 않는다', async () => {
    prisma.event.findUnique.mockResolvedValue(event(null));
    await expect(plan()).resolves.toBeNull();
  });
});

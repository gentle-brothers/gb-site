import { eventInputSchema } from '@gentle-brothers/shared';
import { responseDeadline } from './after-party.deadline.js';
import { AfterPartyService } from './after-party.service.js';

const user = { id: 'me', role: 'MEMBER', status: 'ACTIVE', memberType: 'REGULAR', partId: 'p', isPartLeader: false, position: 'TUTTI' } as never;

describe('뒤풀이', () => {
  const prisma = {
    event: { findUnique: vi.fn() },
    afterPartyResponse: { findUnique: vi.fn(), findMany: vi.fn(), upsert: vi.fn() },
  };
  const notices = { partyStatus: vi.fn() };
  const service = new AfterPartyService(prisma as never, notices as never);
  const event = (over: object = {}) => ({
    type: 'REHEARSAL', targetScope: 'ALL', targetParts: [],
    afterParty: { startsAt: new Date(Date.now() + 3600_000) }, ...over,
  });

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.event.findUnique.mockResolvedValue(event());
  });

  it('응답 마감은 뒤풀이 당일의 한국 시간 자정', () => {
    expect(responseDeadline(new Date('2026-12-19T12:30:00Z')).toISOString()).toBe('2026-12-19T15:00:00.000Z');
    // 한국 시간으로 다음 날 새벽에 시작하면 그날 자정까지
    expect(responseDeadline(new Date('2026-12-19T15:30:00Z')).toISOString()).toBe('2026-12-20T15:00:00.000Z');
  });

  it('답을 바꾸면 순서 시각을 새로 잡고, 같은 답이면 그대로 둔다', async () => {
    prisma.afterPartyResponse.findUnique.mockResolvedValueOnce({ attending: true });
    await service.respond(user, 'e1', true);
    expect(prisma.afterPartyResponse.upsert).not.toHaveBeenCalled();
    prisma.afterPartyResponse.findUnique.mockResolvedValueOnce({ attending: false });
    await service.respond(user, 'e1', true);
    expect(prisma.afterPartyResponse.upsert.mock.calls[0]![0].update.respondedAt).toBeInstanceOf(Date);
  });

  it.each([
    [{ afterParty: null }, 404],
    [{ targetScope: 'PARTS', targetParts: [{ partId: 'other' }] }, 403],
    [{ afterParty: { startsAt: new Date(Date.now() - 48 * 3600_000) } }, 422],
  ])('응답할 수 없는 경우 %#', async (over, status) => {
    prisma.event.findUnique.mockResolvedValue(event(over));
    await expect(service.respond(user, 'e1', true)).rejects.toMatchObject({ status });
  });

  it('참석자는 신청한 순서로, 불참은 수만 준다', async () => {
    const row = (memberId: string, attending: boolean, name: string) => ({ memberId, attending, member: { name, part: { name: '플루트' } } });
    prisma.afterPartyResponse.findMany.mockResolvedValue([row('a', true, '김하늘'), row('b', false, '박서준'), row('me', true, '나')]);
    const result = await service.status(user, { ...event(), id: 'e1', createdById: 'x' } as never, true);
    expect(result.attendees.map((a) => [a.name, a.isMe])).toEqual([['김하늘', false], ['나', true]]);
    expect(result.absent).toBe(1);
    expect(prisma.afterPartyResponse.findMany.mock.calls[0]![0].orderBy[0]).toEqual({ respondedAt: 'asc' });
  });

  it('공연, MT에는 둘 수 없고 일정 시작 뒤여야 한다', () => {
    const input = (type: string, at: string) => ({
      title: 't', type, targetScope: 'ALL', venueId: '0198f3a2-7b1c-7000-8000-000000000001',
      startsAt: '2027-01-23T18:00:00+09:00', endsAt: '2027-01-23T21:00:00+09:00', afterParty: { startsAt: at },
    });
    expect(eventInputSchema.safeParse(input('REHEARSAL', '2027-01-23T21:30:00+09:00')).success).toBe(true);
    expect(eventInputSchema.safeParse(input('CONCERT', '2027-01-23T21:30:00+09:00')).success).toBe(false);
    expect(eventInputSchema.safeParse(input('ETC', '2027-01-23T17:00:00+09:00')).success).toBe(false);
  });
});

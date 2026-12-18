import { eventInputSchema } from '@gentle-brothers/shared';
import { responseDeadline } from './after-party.deadline.js';
import { AfterPartyService, withChatUrl } from './after-party.service.js';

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

  describe('오픈채팅방', () => {
    const chatPrisma = {
      event: { findUnique: vi.fn() },
      afterPartyResponse: { findUnique: vi.fn() },
      afterPartyChatClick: { upsert: vi.fn() },
      member: { findMany: vi.fn() },
    };
    const chatNotices = { sendNudge: vi.fn(), describe: vi.fn(() => '1월 23일 · 연습') };
    const chat = new AfterPartyService(chatPrisma as never, chatNotices as never);
    const staff = { ...(user as object), role: 'STAFF' } as never;
    const party = (over: object = {}) => ({
      type: 'REHEARSAL', targetScope: 'ALL', targetParts: [], id: 'e1', createdById: 'x',
      afterParty: { startsAt: new Date(Date.now() + 3600_000), chatUrl: 'https://open.kakao.com/o/abc' }, ...over,
    });

    beforeEach(() => {
      vi.resetAllMocks();
      chatNotices.describe.mockReturnValue('1월 23일 · 연습');
      chatPrisma.event.findUnique.mockResolvedValue(party());
    });

    it('링크를 누른 기록은 참석으로 응답한 단원만 남긴다', async () => {
      chatPrisma.afterPartyResponse.findUnique.mockResolvedValue({ attending: true });
      await chat.recordChatClick(user, 'e1');
      expect(chatPrisma.afterPartyChatClick.upsert.mock.calls[0]![0]).toMatchObject({ update: {} });
      chatPrisma.afterPartyResponse.findUnique.mockResolvedValue({ attending: false });
      await expect(chat.recordChatClick(user, 'e1')).rejects.toMatchObject({ status: 403 });
      chatPrisma.afterPartyResponse.findUnique.mockResolvedValue(null);
      await expect(chat.recordChatClick(user, 'e1')).rejects.toMatchObject({ status: 403 });
      chatPrisma.event.findUnique.mockResolvedValue(party({ afterParty: { startsAt: new Date(), chatUrl: null } }));
      await expect(chat.recordChatClick(user, 'e1')).rejects.toMatchObject({ status: 404 });
    });

    it('알림은 참석했지만 아직 누르지 않은 대상에게 링크와 함께 보낸다', async () => {
      chatPrisma.member.findMany.mockResolvedValue([{ id: 'a' }]);
      chatNotices.sendNudge.mockResolvedValue({ total: 1, reached: 1 });
      await chat.nudgeChat(staff, 'e1');
      expect(chatPrisma.member.findMany.mock.calls[0]![0].where).toMatchObject({
        afterPartyResponses: { some: { eventId: 'e1', attending: true } },
        afterPartyChatClicks: { none: { eventId: 'e1' } },
      });
      expect(chatNotices.sendNudge).toHaveBeenCalledWith(
        'AFTER_PARTY_CHAT_NUDGE', 'e1', expect.any(Date), ['a'], expect.objectContaining({ chatUrl: 'https://open.kakao.com/o/abc' }),
      );
    });

    it('권한이 없으면 403, 링크가 없으면 422다', async () => {
      await expect(chat.nudgeChat(user, 'e1')).rejects.toMatchObject({ status: 403 });
      chatPrisma.event.findUnique.mockResolvedValue(party({ afterParty: { startsAt: new Date(Date.now() + 3600_000), chatUrl: null } }));
      await expect(chat.nudgeChat(staff, 'e1')).rejects.toMatchObject({ status: 422 });
    });

    it('참석하지 않은 단원에게는 링크를 내려주지 않는다', () => {
      const data = { startsAt: '2027-01-23T12:30:00.000Z', place: null, chatUrl: 'https://open.kakao.com/o/abc' };
      expect(withChatUrl(data, false)).toMatchObject({ startsAt: data.startsAt, chatUrl: null });
      expect(withChatUrl(data, true)?.chatUrl).toBe(data.chatUrl);
      expect(withChatUrl(null, false)).toBeNull();
    });

    it('오픈채팅방, 팀채팅 주소만 받는다', () => {
      const parse = (chatUrl: string | null) =>
        eventInputSchema.safeParse({
          title: 't', type: 'REHEARSAL', targetScope: 'ALL', venueId: '0198f3a2-7b1c-7000-8000-000000000001',
          startsAt: '2027-01-23T18:00:00+09:00', endsAt: '2027-01-23T21:00:00+09:00',
          afterParty: { startsAt: '2027-01-23T21:30:00+09:00', chatUrl },
        }).success;
      expect(parse('https://open.kakao.com/o/gX3k9Pq')).toBe(true);
      expect(parse('https://invite.kakao.com/tc/AbCdEf')).toBe(true);
      expect(parse(null)).toBe(true);
      for (const bad of ['http://open.kakao.com/o/a', 'https://open.kakao.com.evil.com/o/a', 'https://invite.kakao.com.evil.com/tc/a', 'https://kakao.com/tc/a', 'https://evil.com/open.kakao.com/', 'javascript:alert(1)', 'https://open.kakao.com/'])
        expect(parse(bad)).toBe(false);
    });
  });
});

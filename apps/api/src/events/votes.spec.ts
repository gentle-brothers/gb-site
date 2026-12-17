import type { AuthUser } from '../common/current-user.decorator.js';
import { VotesService } from './votes.service.js';

const user = (over: Partial<AuthUser> = {}): AuthUser => ({
  id: 'm1', role: 'MEMBER', status: 'ACTIVE', memberType: 'REGULAR', partId: 'flute',
  isPartLeader: false, position: 'TUTTI', ...over,
});
const row = (over: object = {}) => ({
  type: 'REHEARSAL', targetScope: 'ALL', startsAt: new Date(Date.now() + 3600_000), targetParts: [], ...over,
});

describe('참석 투표', () => {
  const event = { findUnique: vi.fn() };
  const vote = { upsert: vi.fn() };
  const member = { findMany: vi.fn() };
  const part = { findMany: vi.fn() };
  const service = new VotesService({ event, vote, member, part } as never);
  const cast = (who = user()) => service.vote(who, 'e1', { response: 'ATTEND' });

  beforeEach(() => {
    vi.clearAllMocks();
    event.findUnique.mockResolvedValue(row());
  });

  it('한 사람에 한 건으로 저장하고, 다시 투표하면 바꾼다', async () => {
    await cast();
    const query = vote.upsert.mock.calls[0]![0];
    expect(query.where).toEqual({ eventId_memberId: { eventId: 'e1', memberId: 'm1' } });
    expect(query.update).toMatchObject({ response: 'ATTEND' });
  });

  it('대상이 아니면 403 EVENT_NOT_TARGET (다른 파트, 휴단)', async () => {
    event.findUnique.mockResolvedValue(row({ targetScope: 'PARTS', targetParts: [{ partId: 'cello' }] }));
    await expect(cast()).rejects.toMatchObject({ status: 403, response: { code: 'EVENT_NOT_TARGET' } });
    event.findUnique.mockResolvedValue(row());
    await expect(cast(user({ status: 'ON_LEAVE' }))).rejects.toMatchObject({ response: { code: 'EVENT_NOT_TARGET' } });
    expect(vote.upsert).not.toHaveBeenCalled();
  });

  it('시작 이후에는 422 VOTE_CLOSED', async () => {
    event.findUnique.mockResolvedValue(row({ startsAt: new Date(Date.now() - 1000) }));
    await expect(cast()).rejects.toMatchObject({ status: 422, response: { code: 'VOTE_CLOSED' } });
    expect(vote.upsert).not.toHaveBeenCalled();
  });

  it('신입은 연습만 투표하고 명단을 본다', async () => {
    const rookie = user({ memberType: 'NEW' });
    await cast(rookie);
    expect(vote.upsert).toHaveBeenCalled();
    event.findUnique.mockResolvedValue(row({ type: 'CONCERT' }));
    await expect(cast(rookie)).rejects.toMatchObject({ response: { code: 'MEMBER_NOT_REGULAR' } });
    await expect(service.roster(rookie, 'e1')).rejects.toMatchObject({ response: { code: 'MEMBER_NOT_REGULAR' } });
  });

  it('명단: 대상 단원 전원과 응답, 이름과 악기만', async () => {
    event.findUnique.mockResolvedValue(row({ type: 'MT' }));
    member.findMany.mockResolvedValue([
      { id: 'm1', name: '가', partId: 'flute', votes: [{ response: 'ABSENT' }] },
      { id: 'm2', name: '나', partId: null, votes: [] },
    ]);
    part.findMany.mockResolvedValue([]);
    const roster = await service.roster(user(), 'e1');
    expect(roster.members.map((m) => m.response)).toEqual(['ABSENT', null]);
    const query = member.findMany.mock.calls[0]![0];
    expect(query.where).toEqual({ status: 'ACTIVE', memberType: 'REGULAR' });
    expect(Object.keys(query.select)).toEqual(['id', 'name', 'partId', 'votes']);
    expect(part.findMany.mock.calls[0]![0].where).toEqual({ id: { in: ['flute'] } });
  });
});

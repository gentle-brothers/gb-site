import { Prisma } from '../generated/prisma/client.js';
import { AttendanceHistoryService } from './attendance-history.service.js';

const user = {
  id: 'm1', role: 'MEMBER', status: 'ACTIVE', memberType: 'REGULAR', partId: 'flute',
  isPartLeader: false, position: 'TUTTI',
} as const;

const event = (id: string, startsAt: string, record?: object, over: object = {}) => ({
  id, title: id, type: 'REHEARSAL', targetScope: 'ALL', countsAttendance: false, secondStartsAt: null, targetParts: [], segmentParts: [],
  startsAt: new Date(startsAt), endsAt: new Date(Date.parse(startsAt) + 3 * 3600_000),
  attendances: record ? [{ checkInAt: new Date(startsAt), checkOutAt: new Date(startsAt), ...record }] : [],
  ...over,
});
const scored = (status: string, score: string) => ({ status, score: new Prisma.Decimal(score) });

describe('내 출석 기록', () => {
  const prisma = {
    member: { findUniqueOrThrow: vi.fn() },
    memberStateLog: { findMany: vi.fn() },
    event: { findMany: vi.fn() },
    attendance: { findFirst: vi.fn() },
  };
  const service = new AttendanceHistoryService(prisma as never);

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.member.findUniqueOrThrow.mockResolvedValue({ createdAt: new Date('2025-01-01T00:00:00Z') });
    prisma.memberStateLog.findMany.mockResolvedValue([]);
    prisma.attendance.findFirst.mockResolvedValue(null);
  });

  it('지각 1회와 출석 2회면 2.5점이고, 결석은 분모에만 들어간다', async () => {
    prisma.event.findMany.mockResolvedValue([
      event('d', '2025-03-24T10:00:00Z'),
      event('c', '2025-03-17T10:00:00Z', scored('LATE', '0.5')),
      event('b', '2025-03-10T10:00:00Z', scored('PRESENT', '1.0')),
      event('a', '2025-02-10T10:00:00Z', scored('PRESENT', '1.0')),
    ]);
    const result = await service.mine(user, 2025);
    expect(result.summary).toMatchObject({ score: 2.5, attended: 3, total: 4 });
    expect(result.summary.counts).toMatchObject({ PRESENT: 2, LATE: 1, ABSENT: 1 });
    expect(result.months.map((m) => [m.month, m.attended, m.total, m.score])).toEqual([
      [3, 2, 3, 1.5],
      [2, 1, 1, 1],
    ]);
  });

  it('파트 일정은 점수와 출석률에 넣지 않고, 입장한 기록만 보여 준다', async () => {
    const part = { targetScope: 'PARTS', targetParts: [{ partId: 'flute' }] };
    prisma.event.findMany.mockResolvedValue([
      event('missed', '2025-03-12T10:00:00Z', undefined, part),
      event('joined', '2025-03-11T10:00:00Z', scored('PRESENT', '1.0'), part),
      event('all', '2025-03-10T10:00:00Z', scored('PRESENT', '1.0')),
    ]);
    const result = await service.mine(user, 2025);
    expect(result.summary).toMatchObject({ score: 1, attended: 1, total: 1 });
    expect(result.summary.counts.PRESENT).toBe(1);
    expect(result.months[0]!.items.map((i) => [i.eventId, i.counted, i.score])).toEqual([
      ['joined', false, null],
      ['all', true, 1],
    ]);
  });

  it('연습이 아닌 일정은 출석 점수 반영을 켠 것만 센다', async () => {
    prisma.event.findMany.mockResolvedValue([
      event('mt', '2025-03-12T10:00:00Z', undefined, { type: 'MT' }),
      event('concert', '2025-03-11T10:00:00Z', undefined, { type: 'CONCERT', countsAttendance: true }),
    ]);
    const result = await service.mine(user, 2025);
    expect(result.months[0]!.items.map((i) => i.eventId)).toEqual(['concert']);
    expect(result.summary).toMatchObject({ attended: 0, total: 1 });
  });

  it('대상이 아니었던 모임은 넣지 않는다 (다른 파트, 참석하지 않는 부)', async () => {
    prisma.event.findMany.mockResolvedValue([
      event('parts', '2025-03-10T10:00:00Z', undefined, { targetScope: 'PARTS', targetParts: [{ partId: 'cello' }] }),
      event('segments', '2025-03-11T10:00:00Z', undefined, {
        secondStartsAt: new Date('2025-03-11T11:00:00Z'),
        segmentParts: [{ segment: 1, partId: 'cello' }, { segment: 2, partId: 'cello' }],
      }),
    ]);
    expect((await service.mine(user, 2025)).summary.total).toBe(0);
  });

  it('휴단 중이던 때의 모임은 결석으로 잡지 않는다', async () => {
    // 3월 1일 휴단, 4월 1일 복귀
    const log = (createdAt: string, fromStatus: string) => ({
      createdAt: new Date(createdAt), fromStatus, fromMemberType: 'REGULAR',
    });
    prisma.memberStateLog.findMany.mockResolvedValue([
      log('2025-03-01T00:00:00Z', 'ACTIVE'),
      log('2025-04-01T00:00:00Z', 'ON_LEAVE'),
    ]);
    prisma.event.findMany.mockResolvedValue([
      event('after', '2025-04-07T10:00:00Z'),
      event('during', '2025-03-10T10:00:00Z'),
      event('before', '2025-02-10T10:00:00Z'),
    ]);
    const result = await service.mine(user, 2025);
    expect(result.months.flatMap((m) => m.items.map((i) => i.eventId))).toEqual(['after', 'before']);
  });

  it('진행 중인 모임은 참여로 세고 점수와 상태별 수에는 넣지 않는다', async () => {
    const start = new Date(Date.now() - 3600_000).toISOString();
    prisma.event.findMany.mockResolvedValue([
      event('now', start, { ...scored('EARLY_LEAVE', '0.5'), checkOutAt: null }),
    ]);
    const result = await service.mine(user);
    expect(result.summary).toMatchObject({ score: 0, attended: 1, total: 1 });
    expect(result.summary.counts.EARLY_LEAVE).toBe(0);
    expect(result.months[0]!.items[0]).toMatchObject({ inProgress: true, score: null });
  });
});

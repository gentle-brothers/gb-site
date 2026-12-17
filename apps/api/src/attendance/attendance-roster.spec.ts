import { AttendanceRosterService } from './attendance-roster.service.js';

const leader = {
  id: 'leader', role: 'MEMBER', status: 'ACTIVE', memberType: 'REGULAR', partId: 'flute',
  isPartLeader: true, position: 'TUTTI',
} as const;
const staff = { ...leader, id: 'staff', role: 'STAFF', isPartLeader: false } as const;

const event = (over: object = {}) => ({
  id: 'e', title: '연습', type: 'REHEARSAL', targetScope: 'ALL', countsAttendance: false, createdById: 'staff',
  startsAt: new Date('2025-03-10T10:00:00Z'), endsAt: new Date('2025-03-10T13:00:00Z'), secondStartsAt: null,
  targetParts: [], segmentParts: [], ...over,
});
const member = (id: string, over: object = {}) => ({
  id, name: id, partId: 'flute', status: 'ACTIVE', memberType: 'REGULAR',
  votes: [], attendances: [], stateLogs: [], ...over,
});

describe('모임별 출석 현황', () => {
  const prisma = {
    event: { findUnique: vi.fn() },
    member: { findMany: vi.fn() },
    part: { findMany: vi.fn() },
  };
  const service = new AttendanceRosterService(prisma as never);

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.event.findUnique.mockResolvedValue(event());
    prisma.member.findMany.mockResolvedValue([]);
    prisma.part.findMany.mockResolvedValue([]);
  });

  it('투표와 출석을 함께 주고, 기록이 없으면 결석이다', async () => {
    prisma.member.findMany.mockResolvedValue([
      member('came', {
        attendances: [{ status: 'LATE', checkInAt: new Date('2025-03-10T10:30:00Z'), checkOutAt: null }],
      }),
      member('voted', { votes: [{ response: 'ATTEND' }] }),
    ]);
    const result = await service.find(staff, 'e');
    expect(result.members.map((m) => [m.id, m.status, m.response])).toEqual([
      ['came', 'LATE', null],
      ['voted', 'ABSENT', 'ATTEND'],
    ]);
    expect(result).toMatchObject({ scored: true, onlyMyPart: false });
  });

  it('모임 때 휴단이던 단원은 빼고, 그 뒤에 휴단한 단원은 넣는다', async () => {
    const log = (fromStatus: string) => [{ fromStatus, fromMemberType: 'REGULAR', createdAt: new Date() }];
    prisma.member.findMany.mockResolvedValue([
      member('was-leave', { stateLogs: log('ON_LEAVE') }),
      member('leave-later', { status: 'ON_LEAVE', stateLogs: log('ACTIVE') }),
    ]);
    expect((await service.find(staff, 'e')).members.map((m) => m.id)).toEqual(['leave-later']);
  });

  it('전체 일정은 파트장이 볼 수 없다', async () => {
    await expect(service.find(leader, 'e')).rejects.toMatchObject({ response: { code: 'ROLE_REQUIRED' } });
    expect(prisma.member.findMany).not.toHaveBeenCalled();
  });

  it('파트 일정은 만든 사람이 전체를, 대상 파트의 다른 파트 담당은 자기 파트만 본다', async () => {
    const parts = { targetScope: 'PARTS', targetParts: [{ partId: 'flute' }, { partId: 'oboe' }] };
    prisma.event.findUnique.mockResolvedValue(event({ ...parts, createdById: 'leader' }));
    expect((await service.find(leader, 'e')).onlyMyPart).toBe(false);
    expect(prisma.member.findMany.mock.calls[0]![0].where).not.toHaveProperty('partId');

    prisma.event.findUnique.mockResolvedValue(event(parts));
    expect(await service.find(leader, 'e')).toMatchObject({ onlyMyPart: true, scored: false });
    expect(prisma.member.findMany.mock.calls[1]![0].where).toMatchObject({ partId: 'flute' });

    await expect(service.find({ ...leader, partId: 'cello' }, 'e')).rejects.toMatchObject({ status: 403 });
  });
});

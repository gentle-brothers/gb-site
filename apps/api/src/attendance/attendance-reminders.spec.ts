import { AttendanceRemindersService } from './attendance-reminders.service.js';

const MIN = 60_000;
const start = new Date(Date.now() + 60 * MIN);
const second = new Date(start.getTime() + 90 * MIN);
const event = (over: object = {}) => ({
  id: 'e', title: '정기연습', type: 'REHEARSAL', targetScope: 'ALL', countsAttendance: false,
  startsAt: start, endsAt: new Date(start.getTime() + 180 * MIN), secondStartsAt: second,
  policy: { lateAfterMin: 10 },
  segmentParts: [{ segment: 1, partId: 'strings' }, { segment: 2, partId: 'winds' }],
  ...over,
});

describe('출석 알림', () => {
  const prisma = {
    event: { findMany: vi.fn(), findUnique: vi.fn() },
    vote: { findMany: vi.fn() },
    attendance: { findMany: vi.fn() },
  };
  const handlers = new Map<string, (job: any) => Promise<any>>();
  const queue = {
    register: vi.fn((type: string, handler: any) => handlers.set(type, handler)),
    scheduleNew: vi.fn(), schedule: vi.fn(), cancelForEvent: vi.fn(),
  };
  const service = new AttendanceRemindersService(prisma as never, queue as never);
  service.onModuleInit();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.event.findMany.mockResolvedValue([event()]);
    prisma.event.findUnique.mockResolvedValue(event());
    prisma.vote.findMany.mockResolvedValue(
      [['a', 'strings'], ['b', 'winds'], ['c', 'winds']].map(([id, partId]) => ({ member: { id, partId } })),
    );
    prisma.attendance.findMany.mockResolvedValue([{ memberId: 'c' }]);
  });
  const run = (type: string, startsAt: Date) =>
    handlers.get(type)!({ type, eventId: 'e', payload: { startsAt: startsAt.toISOString() } });

  it('부마다 시작 10·5·1분 전과 지각 기준 시각에 예약한다', async () => {
    await service.created(['e']);
    const jobs = queue.scheduleNew.mock.calls[0]![0] as { dedupeKey: string; runAt: Date }[];
    expect(jobs.map((j) => [j.dedupeKey, (j.runAt.getTime() - start.getTime()) / MIN])).toEqual([
      ['ATTENDANCE_START:e:1:10', -10], ['ATTENDANCE_START:e:1:5', -5], ['ATTENDANCE_START:e:1:1', -1], ['ATTENDANCE_MISSING:e:1', 10],
      ['ATTENDANCE_START:e:2:10', 80], ['ATTENDANCE_START:e:2:5', 85], ['ATTENDANCE_START:e:2:1', 89], ['ATTENDANCE_MISSING:e:2', 100],
      ['CHECK_OUT_MISSING:e', 180],
    ]);
  });

  it('2부부터 참석하는 단원은 2부 시각에 받고, 이미 입장한 단원은 미입장 알림을 받지 않는다', async () => {
    expect((await run('ATTENDANCE_START', start)).memberIds).toEqual(['a']);
    expect((await run('ATTENDANCE_START', second)).memberIds).toEqual(['b']);
    expect((await run('ATTENDANCE_MISSING', second)).memberIds).toEqual(['b']);
  });

  it('퇴장 알림은 퇴장 없이 조퇴로 남은 단원에게, 버튼이 닫히기 전까지만 보낸다', async () => {
    prisma.event.findUnique.mockResolvedValue(event({ endsAt: new Date(Date.now() - MIN) }));
    prisma.attendance.findMany.mockResolvedValue([{ memberId: 'a' }]);
    expect((await run('CHECK_OUT_MISSING', start)).memberIds).toEqual(['a']);
    expect(prisma.attendance.findMany.mock.calls[0]![0].where).toMatchObject({ checkOutAt: null });
    prisma.event.findUnique.mockResolvedValue(event({ endsAt: new Date(Date.now() - 31 * MIN) }));
    expect(await run('CHECK_OUT_MISSING', start)).toBeNull();
  });

  it('출석을 받지 않는 일정이나 지난 알림은 보내지 않고, 수정하면 다시 잡는다', async () => {
    expect(await run('ATTENDANCE_START', new Date(Date.now() - 2 * MIN))).toBeNull();
    prisma.event.findUnique.mockResolvedValue(event({ type: 'MT' }));
    expect(await run('ATTENDANCE_START', start)).toBeNull();
    prisma.event.findMany.mockResolvedValue([event({ type: 'MT' })]);
    await service.updated('e');
    expect(queue.cancelForEvent).toHaveBeenCalledWith('e', ['ATTENDANCE_START', 'ATTENDANCE_MISSING', 'CHECK_OUT_MISSING']);
    expect(queue.schedule).not.toHaveBeenCalled();
  });
});

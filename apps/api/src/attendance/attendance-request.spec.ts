import { AttendanceRequestNoticeService } from './attendance-request-notice.service.js';
import { AttendanceService } from './attendance.service.js';
import { calculateApprovedRequest } from './calculate-attendance.js';

const MIN = 60_000;
const user = { id: 'u', partId: 'p', role: 'MEMBER', status: 'ACTIVE', memberType: 'REGULAR' } as never;
const event = (startsInMin: number) => ({
  id: 'e', type: 'REHEARSAL', targetScope: 'ALL', countsAttendance: false, targetParts: [], segmentParts: [],
  startsAt: new Date(Date.now() + startsInMin * MIN), endsAt: new Date(Date.now() + (startsInMin + 180) * MIN),
  secondStartsAt: null, venue: { lat: 0, lng: 0, radiusM: 500 }, policy: {},
});

describe('임시 출석', () => {
  const prisma = {
    event: { findUnique: vi.fn() },
    attendance: { findUnique: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
    attendanceRequest: { create: vi.fn(), findUnique: vi.fn() },
    member: { findMany: vi.fn(), count: vi.fn() },
    $transaction: vi.fn((work: (tx: unknown) => unknown) => work(prisma)),
  };
  const service = new AttendanceService(prisma as never);
  const handlers = new Map<string, (job: any) => Promise<any>>();
  const queue = { register: (type: string, h: any) => handlers.set(type, h), schedule: vi.fn() };
  const notices = new AttendanceRequestNoticeService(prisma as never, queue as never);
  notices.onModuleInit();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.event.findUnique.mockResolvedValue(event(0));
    prisma.attendance.create.mockResolvedValue({ id: 'a' });
    prisma.attendanceRequest.create.mockResolvedValue({ id: 'r' });
  });

  it('위치 없이 신청하면 점수 없는 승인 대기가 된다', async () => {
    await expect(service.request(user, 'e', { reason: 'PERMISSION_DENIED' })).resolves.toBe('r');
    expect(prisma.attendance.create.mock.calls[0]![0].data).toMatchObject({ status: 'PENDING', score: null });
  });

  it('두 번 신청하면 409, 시간창 밖이면 422다', async () => {
    prisma.attendance.findUnique.mockResolvedValue({ id: 'a', checkInAt: new Date() });
    await expect(service.request(user, 'e', { reason: 'OTHER' })).rejects.toMatchObject({ status: 409 });
    prisma.event.findUnique.mockResolvedValue(event(120));
    await expect(service.request(user, 'e', { reason: 'OTHER' })).rejects.toMatchObject({ status: 422 });
  });

  it('운영진이 정한 상태는 퇴장해도 남고, 결석 처리한 단원은 입장할 수 없다', async () => {
    const policy = { lateAfterMin: 10, earlyLeaveBeforeMin: 10, scorePresent: 1, scoreLate: 0.5, scoreLateAndEarly: 0.5 };
    prisma.event.findUnique.mockResolvedValue({ ...event(-30), policy });
    prisma.attendance.updateMany.mockResolvedValue({ count: 1 });
    // 30분 늦게 들어왔지만 운영진이 출석으로 고쳤다.
    prisma.attendance.findUnique.mockResolvedValue({
      id: 'a', eventId: 'e', status: 'PRESENT', score: 1, checkInAt: new Date(), checkOutAt: null,
    });
    await service.checkOut(user, 'e', { lat: 0, lng: 0 });
    expect(prisma.attendance.updateMany.mock.calls[0]![0].data).not.toHaveProperty('status');

    prisma.attendance.findUnique.mockResolvedValue({ id: 'a', status: 'ABSENT', checkInAt: null });
    await expect(service.checkIn(user, 'e', { lat: 0, lng: 0 })).rejects.toMatchObject({ status: 422 });
  });

  it('알림은 같은 파트의 파트장에게만 보내고, 파트장이 없으면 예약하지 않는다', async () => {
    prisma.member.count.mockResolvedValueOnce(0);
    await expect(notices.requested(user, 'r')).resolves.toEqual({ hasLeader: false });
    expect(queue.schedule).not.toHaveBeenCalled();
    prisma.attendanceRequest.findUnique.mockResolvedValue({
      reason: 'OTHER', decision: null,
      attendance: { event: { id: 'e', title: '연습' }, member: { id: 'u', name: '가', partId: 'p', part: { name: '플루트' } } },
    });
    prisma.member.findMany.mockResolvedValue([{ id: 'leader' }]);
    const plan = await handlers.get('ATTENDANCE_REQUESTED')!({ payload: { requestId: 'r' } });
    expect(plan.memberIds).toEqual(['leader']);
    expect(prisma.member.findMany.mock.calls[0]![0].where).toMatchObject({ partId: 'p', isPartLeader: true, id: { not: 'u' } });
  });

  it('승인할 때 퇴장 기록이 없으면 정상 퇴장으로 보고 지각만 판정한다', () => {
    const window = { startsAt: new Date('2027-01-12T09:00:00Z'), endsAt: new Date('2027-01-12T12:00:00Z') };
    const policy = { lateAfterMin: 10, earlyLeaveBeforeMin: 10, scorePresent: 1, scoreLate: 0.5 } as never;
    expect(calculateApprovedRequest(window, policy, new Date('2027-01-12T09:02:00Z'), null).status).toBe('PRESENT');
    expect(calculateApprovedRequest(window, policy, new Date('2027-01-12T09:20:00Z'), null).status).toBe('LATE');
  });
});

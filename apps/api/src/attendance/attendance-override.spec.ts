import { attendanceOverrideSchema } from '@gentle-brothers/shared';
import { AttendanceOverrideService } from './attendance-override.service.js';

const staff = { id: 'admin', role: 'STAFF' } as never;
const event = {
  type: 'REHEARSAL', targetScope: 'ALL', countsAttendance: false, targetParts: [], segmentParts: [], secondStartsAt: null,
  startsAt: new Date('2027-01-12T09:00:00Z'), endsAt: new Date('2027-01-12T12:00:00Z'),
  policy: { lateAfterMin: 10, earlyLeaveBeforeMin: 10, scorePresent: 1, scoreLate: 0.5 },
};

describe('운영진 출석 수정', () => {
  const prisma = {
    event: { findUnique: vi.fn() },
    member: { findUnique: vi.fn() },
    attendance: { findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
    attendanceRequest: { updateMany: vi.fn() },
    attendanceLog: { create: vi.fn() },
    $transaction: vi.fn((work: (tx: unknown) => unknown) => work(prisma)),
  };
  const service = new AttendanceOverrideService(prisma as never);
  const input = {
    status: 'PRESENT' as const, checkInAt: '2027-01-12T09:00:00Z', checkOutAt: '2027-01-12T12:00:00Z', reason: '버튼 오류',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.event.findUnique.mockResolvedValue(event);
    prisma.member.findUnique.mockResolvedValue({ id: 'm', partId: 'p', memberType: 'REGULAR', status: 'ACTIVE' });
    prisma.attendance.create.mockResolvedValue({ id: 'a' });
    prisma.attendance.update.mockResolvedValue({ id: 'a' });
  });

  it('기록이 없으면 새로 만들고, 점수와 이력을 남긴다', async () => {
    await service.save(staff, 'e', 'm', input);
    expect(prisma.attendance.create.mock.calls[0]![0].data).toMatchObject({ status: 'PRESENT', score: 1 });
    expect(prisma.attendanceLog.create.mock.calls[0]![0].data).toMatchObject({
      changedById: 'admin', fromStatus: null, toStatus: 'PRESENT', reason: '버튼 오류',
    });
  });

  it('결석으로 고치면 시각과 점수를 비우고, 대기 중인 신청은 반려로 남긴다', async () => {
    prisma.attendance.findUnique.mockResolvedValue({ id: 'a', status: 'PENDING', checkInAt: new Date(), checkOutAt: null });
    await service.save(staff, 'e', 'm', { ...input, status: 'ABSENT' });
    expect(prisma.attendance.update.mock.calls[0]![0].data).toEqual({ status: 'ABSENT', score: null, checkInAt: null, checkOutAt: null });
    expect(prisma.attendanceRequest.updateMany.mock.calls[0]![0].data).toMatchObject({ decision: 'REJECTED' });
  });

  it('본인 출석은 403이고, 사유와 입장 시각이 없으면 저장할 수 없다', async () => {
    await expect(service.save(staff, 'e', 'admin', input)).rejects.toMatchObject({ status: 403 });
    expect(prisma.attendanceLog.create).not.toHaveBeenCalled();
    expect(attendanceOverrideSchema.safeParse({ ...input, reason: ' ' }).success).toBe(false);
    expect(attendanceOverrideSchema.safeParse({ ...input, checkInAt: null }).success).toBe(false);
  });
});

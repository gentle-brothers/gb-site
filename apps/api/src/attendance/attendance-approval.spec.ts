import { AttendanceApprovalService } from './attendance-approval.service.js';

const leader = { id: 'l', role: 'MEMBER', status: 'ACTIVE', partId: 'p', isPartLeader: true } as never;
const request = (partId = 'p', memberId = 'm') => ({
  id: 'r',
  attendance: {
    id: 'a', status: 'PENDING', checkInAt: new Date('2027-01-12T09:20:00Z'), checkOutAt: null,
    member: { id: memberId, partId },
    event: {
      startsAt: new Date('2027-01-12T09:00:00Z'), endsAt: new Date('2027-01-12T12:00:00Z'), secondStartsAt: null,
      segmentParts: [], policy: { lateAfterMin: 10, earlyLeaveBeforeMin: 10, scoreLate: 0.5 },
    },
  },
});

describe('임시 출석 승인', () => {
  const prisma = {
    attendanceRequest: { findUnique: vi.fn(), updateMany: vi.fn() },
    attendance: { update: vi.fn() },
    attendanceLog: { create: vi.fn() },
    $transaction: vi.fn((work: (tx: unknown) => unknown) => work(prisma)),
  };
  const service = new AttendanceApprovalService(prisma as never);

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.attendanceRequest.findUnique.mockResolvedValue(request());
    prisma.attendanceRequest.updateMany.mockResolvedValue({ count: 1 });
  });

  it('승인하면 신청 시각으로 상태와 점수를 정하고 이력을 남긴다', async () => {
    await service.decide(leader, 'r', 'APPROVED');
    expect(prisma.attendance.update.mock.calls[0]![0].data).toEqual({ status: 'LATE', score: 0.5 });
    expect(prisma.attendanceLog.create.mock.calls[0]![0].data).toMatchObject({
      changedById: 'l', fromStatus: 'PENDING', toStatus: 'LATE',
    });
  });

  it('반려하면 점수 없는 REJECTED가 된다', async () => {
    await service.decide(leader, 'r', 'REJECTED');
    expect(prisma.attendance.update.mock.calls[0]![0].data).toEqual({ status: 'REJECTED', score: null });
  });

  it('다른 파트는 PART_SCOPE_FORBIDDEN, 본인 신청은 403, 처리한 신청은 409다', async () => {
    prisma.attendanceRequest.findUnique.mockResolvedValue(request('other'));
    await expect(service.decide(leader, 'r', 'APPROVED')).rejects.toMatchObject({
      response: { code: 'PART_SCOPE_FORBIDDEN' },
    });
    prisma.attendanceRequest.findUnique.mockResolvedValue(request('p', 'l'));
    await expect(service.decide(leader, 'r', 'APPROVED')).rejects.toMatchObject({ status: 403 });
    prisma.attendanceRequest.findUnique.mockResolvedValue(request());
    prisma.attendanceRequest.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.decide(leader, 'r', 'APPROVED')).rejects.toMatchObject({ status: 409 });
    expect(prisma.attendance.update).not.toHaveBeenCalled();
  });
});

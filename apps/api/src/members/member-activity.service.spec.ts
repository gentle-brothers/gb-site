import { MemberActivityService } from './member-activity.service.js';

const MEMBER = '0198f3a2-7b1c-7000-8000-0000000000a1';
const SINCE = new Date('2026-12-01T00:00:00Z');

describe('MemberActivityService', () => {
  const vote = { findFirst: vi.fn() };
  const attendance = { findFirst: vi.fn(), count: vi.fn() };
  const legacyAttendance = { count: vi.fn() };
  const service = new MemberActivityService({ vote, attendance, legacyAttendance } as never);

  beforeEach(() => {
    vi.resetAllMocks();
    vote.findFirst.mockResolvedValue(null);
    attendance.findFirst.mockResolvedValue(null);
  });

  describe('hasRecordsSince', () => {
    it('투표도 출석도 없으면 false', async () => {
      await expect(service.hasRecordsSince(MEMBER, SINCE)).resolves.toBe(false);
    });

    it('승인 뒤 투표가 있으면 true', async () => {
      vote.findFirst.mockResolvedValue({ id: 'v1' });
      await expect(service.hasRecordsSince(MEMBER, SINCE)).resolves.toBe(true);
      expect(vote.findFirst.mock.calls[0]![0].where).toEqual({ memberId: MEMBER, respondedAt: { gte: SINCE } });
    });

    it('승인 뒤 출석이 있으면 true, 결석 행은 세지 않는다', async () => {
      attendance.findFirst.mockResolvedValue({ id: 'a1' });
      await expect(service.hasRecordsSince(MEMBER, SINCE)).resolves.toBe(true);
      expect(attendance.findFirst.mock.calls[0]![0].where).toEqual({
        memberId: MEMBER,
        createdAt: { gte: SINCE },
        status: { not: 'ABSENT' },
      });
    });
  });

  describe('countPromotionAttendance', () => {
    it('연습 출석 2회와 과거 출석 1회면 3', async () => {
      attendance.count.mockResolvedValue(2);
      legacyAttendance.count.mockResolvedValue(1);
      await expect(service.countPromotionAttendance(MEMBER)).resolves.toBe(3);
    });

    it('연습이고 취소되지 않은 일정의 출석, 지각, 조퇴만 센다', async () => {
      attendance.count.mockResolvedValue(0);
      legacyAttendance.count.mockResolvedValue(0);
      await service.countPromotionAttendance(MEMBER);
      expect(attendance.count.mock.calls[0]![0].where).toEqual({
        memberId: MEMBER,
        status: { in: ['PRESENT', 'LATE', 'EARLY_LEAVE', 'LATE_AND_EARLY_LEAVE'] },
        event: { type: 'REHEARSAL', canceledAt: null },
      });
    });
  });
});

import { Injectable } from '@nestjs/common';
import { AttendanceStatus, EventType } from '@gentle-brothers/shared';
import { PrismaService } from '../prisma/prisma.service.js';

/** 정단원 전환 조건에 세는 출석 상태. 결석, 승인 대기(PENDING), 반려는 세지 않는다. */
const COUNTED_STATUSES = [
  AttendanceStatus.PRESENT,
  AttendanceStatus.LATE,
  AttendanceStatus.EARLY_LEAVE,
  AttendanceStatus.LATE_AND_EARLY_LEAVE,
];

const KST_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' });

@Injectable()
export class MemberActivityService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 단원이 `since` 이후 앱에서 남긴 기록(참석 투표, 출석)이 있는지. 가입 승인을 되돌릴 수 있는지 판단할 때 쓴다.
   * 결석 행은 시스템이 만들 수 있어 단원이 한 일이 아니므로 세지 않는다.
   */
  async hasRecordsSince(memberId: string, since: Date): Promise<boolean> {
    const [vote, attendance] = await Promise.all([
      this.prisma.vote.findFirst({
        where: { memberId, respondedAt: { gte: since } },
        select: { id: true },
      }),
      this.prisma.attendance.findFirst({
        where: { memberId, createdAt: { gte: since }, status: { not: AttendanceStatus.ABSENT } },
        select: { id: true },
      }),
    ]);
    return vote !== null || attendance !== null;
  }

  /**
   * 신입의 정단원 전환 조건에 세는 출석 횟수 (설계서 6.2).
   * 앱 출석(공식 연습, 곧 전체 대상 연습의 출석, 지각, 조퇴. 파트 연습은 세지 않는다)과 과거 출석(LegacyAttendance)을 더한다.
   */
  async countPromotionAttendance(memberId: string): Promise<number> {
    const [app, legacy] = await Promise.all([
      this.prisma.attendance.count({
        where: {
          memberId,
          status: { in: COUNTED_STATUSES },
          event: { type: EventType.REHEARSAL, targetScope: 'ALL' },
        },
      }),
      this.prisma.legacyAttendance.count({ where: { memberId } }),
    ]);
    return app + legacy;
  }

  /** 조건에 세는 출석일. `countPromotionAttendance`와 같은 기준이다. */
  async promotionDates(memberId: string): Promise<{ date: string; legacy: boolean }[]> {
    const [app, legacy] = await Promise.all([
      this.prisma.attendance.findMany({
        where: {
          memberId,
          status: { in: COUNTED_STATUSES },
          event: { type: EventType.REHEARSAL, targetScope: 'ALL' },
        },
        select: { event: { select: { startsAt: true } } },
      }),
      this.prisma.legacyAttendance.findMany({ where: { memberId }, select: { date: true } }),
    ]);
    return [
      ...legacy.map((l) => ({ date: l.date.toISOString().slice(0, 10), legacy: true })),
      ...app.map((a) => ({ date: KST_DATE.format(a.event.startsAt), legacy: false })),
    ].sort((a, b) => a.date.localeCompare(b.date));
  }
}

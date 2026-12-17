import { Injectable } from '@nestjs/common';
import {
  AttendanceStatus,
  CHECK_OUT_CLOSE_AFTER_MIN,
  countsForAttendance,
  isEventTarget,
  memberWindow,
  type AttendanceTally,
  type MyAttendanceDto,
  type MyAttendanceItem,
} from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import { Prisma } from '../generated/prisma/client.js';
import { memberStateAt } from '../members/member-state-log.js';
import { PrismaService } from '../prisma/prisma.service.js';

const ATTENDED: string[] = [
  AttendanceStatus.PRESENT,
  AttendanceStatus.LATE,
  AttendanceStatus.EARLY_LEAVE,
  AttendanceStatus.LATE_AND_EARLY_LEAVE,
];

/** 한국 시간의 연도와 월 */
const kst = (at: Date) => {
  const local = new Date(at.getTime() + 9 * 3600_000);
  return { year: local.getUTCFullYear(), month: local.getUTCMonth() + 1 };
};

/**
 * 합계. 점수는 Decimal로 더한다.
 * 반영하지 않는 모임(파트 일정)과 승인 대기는 분모에서 빼고, 진행 중인 모임은 참여로만 센다. 과거 출석과 앱 도입 전 점수는 넣지 않는다.
 */
function tally(items: (MyAttendanceItem & { points: Prisma.Decimal | null })[]): AttendanceTally {
  const counted = items.filter((i) => i.counted && i.status !== AttendanceStatus.PENDING);
  return {
    total: counted.length,
    attended: counted.filter((i) => ATTENDED.includes(i.status)).length,
    score: items.reduce((sum, i) => (i.points ? sum.plus(i.points) : sum), new Prisma.Decimal(0)).toNumber(),
  };
}

@Injectable()
export class AttendanceHistoryService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 내 출석 기록. 출석 기록이 있는 모임과, 기록 없이 끝난 전체 일정 중 그때 내가 대상이었던 것(결석)이다.
   * 그때의 상태와 신분은 상태 이력으로 보고, 파트는 지금 파트를 쓴다. 앱에 등록되기 전의 모임은 뺀다.
   */
  async mine(user: AuthUser, requested?: number): Promise<MyAttendanceDto> {
    const now = new Date();
    const year = requested ?? kst(now).year;
    const member = await this.prisma.member.findUniqueOrThrow({
      where: { id: user.id },
      select: { createdAt: true },
    });
    const logs = await this.prisma.memberStateLog.findMany({
      where: { memberId: user.id },
      orderBy: { createdAt: 'asc' },
    });
    const recorded = { attendances: { some: { memberId: user.id } } };
    const events = await this.prisma.event.findMany({
      where: {
        startsAt: { gte: new Date(`${year}-01-01T00:00:00+09:00`), lt: new Date(`${year + 1}-01-01T00:00:00+09:00`) },
        AND: [
          { OR: [{ startsAt: { gte: member.createdAt } }, recorded] },
          { OR: [{ endsAt: { lte: now } }, recorded] },
        ],
      },
      orderBy: { startsAt: 'desc' },
      include: {
        targetParts: { select: { partId: true } },
        segmentParts: { select: { partId: true, segment: true } },
        attendances: { where: { memberId: user.id } },
      },
    });

    const items = events.flatMap((event) => {
      const record = event.attendances[0];
      const counted = countsForAttendance(event);
      // 반영하지 않는 모임은 입장한 기록만 보여 주고 결석을 만들지 않는다.
      if (!record && !counted) return [];
      if (!record) {
        const state = memberStateAt(logs, user, event.startsAt);
        const segment = (no: number) => ({
          partIds: event.segmentParts.filter((p) => p.segment === no).map((p) => p.partId),
        });
        const target = isEventTarget(
          { type: event.type, targetScope: event.targetScope, partIds: event.targetParts.map((p) => p.partId) },
          { ...state, partId: user.partId },
        );
        const window = memberWindow(
          {
            startsAt: event.startsAt.toISOString(),
            endsAt: event.endsAt.toISOString(),
            split: event.secondStartsAt
              ? { secondStartsAt: event.secondStartsAt.toISOString(), first: segment(1), second: segment(2) }
              : null,
          },
          user.partId,
        );
        if (!target || !window) return [];
      }
      const inProgress =
        Boolean(record?.checkInAt) &&
        !record?.checkOutAt &&
        now.getTime() <= event.endsAt.getTime() + CHECK_OUT_CLOSE_AFTER_MIN * 60_000;
      const points = inProgress || !counted ? null : (record?.score ?? null);
      return [
        {
          eventId: event.id,
          title: event.title,
          type: event.type,
          startsAt: event.startsAt.toISOString(),
          checkInAt: record?.checkInAt?.toISOString() ?? null,
          checkOutAt: record?.checkOutAt?.toISOString() ?? null,
          status: record?.status ?? AttendanceStatus.ABSENT,
          score: points === null ? null : Number(points),
          inProgress,
          counted,
          points,
        },
      ];
    });

    // 진행 중인 모임은 상태가 확정되지 않아 상태별 수에 넣지 않는다.
    const count = (status: AttendanceStatus) => items.filter((i) => i.counted && !i.inProgress && i.status === status).length;
    const months = [...new Set(items.map((i) => kst(new Date(i.startsAt)).month))].map((month) => {
      const inMonth = items.filter((i) => kst(new Date(i.startsAt)).month === month);
      return { month, ...tally(inMonth), items: inMonth.map(({ points: _, ...item }) => item) };
    });
    const first = await this.prisma.attendance.findFirst({
      where: { memberId: user.id },
      orderBy: { event: { startsAt: 'asc' } },
      select: { event: { select: { startsAt: true } } },
    });

    return {
      year,
      firstYear: Math.min(kst(member.createdAt).year, first ? kst(first.event.startsAt).year : Infinity),
      summary: {
        ...tally(items),
        counts: {
          PRESENT: count(AttendanceStatus.PRESENT),
          LATE: count(AttendanceStatus.LATE),
          EARLY_LEAVE: count(AttendanceStatus.EARLY_LEAVE),
          LATE_AND_EARLY_LEAVE: count(AttendanceStatus.LATE_AND_EARLY_LEAVE),
          ABSENT: count(AttendanceStatus.ABSENT),
        },
      },
      months,
    };
  }
}

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { CHECK_OUT_CLOSE_AFTER_MIN, memberWindow, recordsAttendance } from '@gentle-brothers/shared';
import type { NotificationJob } from '../generated/prisma/client.js';
import { NotificationQueue, type NotificationPlan, type ScheduleInput } from '../notifications/notification-queue.js';
import { PrismaService } from '../prisma/prisma.service.js';

const MIN = 60_000;
/** 시작 몇 분 전에 알리는지 */
const BEFORE_MIN = [10, 5, 1];
const TYPES = ['ATTENDANCE_START', 'ATTENDANCE_MISSING', 'CHECK_OUT_MISSING'] as const;

const CLOCK = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

const include = {
  policy: { select: { lateAfterMin: true } },
  segmentParts: { select: { partId: true, segment: true } },
} as const;

/**
 * 출석 알림 (#63). 시작 10분·5분·1분 전과 지각 기준 시각에는 '참석'에 투표하고 아직 입장하지 않은 단원에게,
 * 종료 시각에는 입장하고 퇴장하지 않은 단원에게 보낸다.
 */
@Injectable()
export class AttendanceRemindersService implements OnModuleInit {
  private readonly logger = new Logger(AttendanceRemindersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: NotificationQueue,
  ) {}

  onModuleInit() {
    for (const type of TYPES) this.queue.register(type, (job) => this.plan(job));
  }

  /** 새 일정의 알림을 한 번에 예약한다. */
  async created(eventIds: string[]) {
    await this.safely(async () => this.queue.scheduleNew(await this.jobs(eventIds)));
  }

  /** 시각, 부 구성, 점수 반영 여부가 바뀔 수 있어 다시 잡는다. 이미 보낸 것은 같은 시각이면 다시 보내지 않는다. */
  async updated(eventId: string) {
    await this.safely(async () => {
      await this.queue.cancelForEvent(eventId, [...TYPES]);
      for (const job of await this.jobs([eventId])) await this.queue.schedule(job);
    });
  }

  /** 1부·2부로 나눈 연습은 시작 시각마다 따로 예약한다. */
  private async jobs(eventIds: string[]): Promise<ScheduleInput[]> {
    const events = await this.prisma.event.findMany({ where: { id: { in: eventIds } }, include });
    const now = new Date();
    return events.filter(recordsAttendance).flatMap((event) => {
      const starts = [event.startsAt, ...(event.secondStartsAt ? [event.secondStartsAt] : [])];
      const checkOut = {
        type: 'CHECK_OUT_MISSING' as const,
        runAt: event.endsAt,
        dedupeKey: `CHECK_OUT_MISSING:${event.id}`,
        eventId: event.id,
        payload: {},
      };
      const beforeStart = starts.flatMap((start, index) => {
        const job = (type: (typeof TYPES)[number], offsetMin: number, suffix: string, payload: Record<string, string>) => ({
          type,
          runAt: new Date(start.getTime() + offsetMin * MIN),
          dedupeKey: `${type}:${event.id}:${index + 1}${suffix}`,
          eventId: event.id,
          payload: { startsAt: start.toISOString(), ...payload },
        });
        return [
          ...BEFORE_MIN.map((before) => job('ATTENDANCE_START', -before, `:${before}`, { before: String(before) })),
          job('ATTENDANCE_MISSING', event.policy.lateAfterMin, '', {}),
        ];
      });
      return [...beforeStart, checkOut].filter((j) => j.runAt > now);
    });
  }

  private async plan(job: NotificationJob): Promise<NotificationPlan> {
    const event = await this.prisma.event.findUnique({ where: { id: job.eventId! }, include });
    if (!event || !recordsAttendance(event)) return null;
    if (job.type === 'CHECK_OUT_MISSING') return this.checkOutPlan(event);
    const { startsAt, before = '10' } = job.payload as { startsAt: string; before?: string };
    const start = new Date(startsAt);
    const missing = job.type === 'ATTENDANCE_MISSING';
    // 늦게 실행돼 의미가 없어졌으면 보내지 않는다.
    // 시작 전 알림은 실행이 조금 늦어도 보내도록 1분의 여유를 둔다.
    if (Date.now() >= (missing ? event.endsAt.getTime() : start.getTime() + MIN)) return null;

    const segment = (no: number) => ({
      partIds: event.segmentParts.filter((p) => p.segment === no).map((p) => p.partId),
    });
    const time = {
      startsAt: event.startsAt.toISOString(),
      endsAt: event.endsAt.toISOString(),
      split: event.secondStartsAt
        ? { secondStartsAt: event.secondStartsAt.toISOString(), first: segment(1), second: segment(2) }
        : null,
    };
    const votes = await this.prisma.vote.findMany({
      where: { eventId: event.id, response: 'ATTEND' },
      select: { member: { select: { id: true, partId: true } } },
    });
    let memberIds = votes
      .filter(({ member }) => memberWindow(time, member.partId)?.startsAt === startsAt)
      .map(({ member }) => member.id);

    // 입장했거나 임시 출석을 신청한 단원은 뺀다.
    const done = await this.prisma.attendance.findMany({
      where: { eventId: event.id, OR: [{ checkInAt: { not: null } }, { request: { isNot: null } }] },
      select: { memberId: true },
    });
    const arrived = new Set(done.map((a) => a.memberId));
    memberIds = memberIds.filter((id) => !arrived.has(id));

    return {
      memberIds,
      message: {
        title: missing ? '아직 입장 전이에요' : `${before}분 뒤에 시작해요`,
        body: `${CLOCK.format(start)} 시작 · ${event.title}. 도착하면 입장해 주세요.`,
        url: `/schedule/${event.id}`,
      },
    };
  }

  /** 퇴장하지 않아 조퇴로 남는 단원. 임시 출석이나 운영진 수정으로 확정된 사람은 상태가 달라 빠진다. */
  private async checkOutPlan(event: { id: string; title: string; endsAt: Date }): Promise<NotificationPlan> {
    // 퇴장 버튼이 닫힌 뒤에는 보내지 않는다.
    if (Date.now() >= event.endsAt.getTime() + CHECK_OUT_CLOSE_AFTER_MIN * MIN) return null;
    const rows = await this.prisma.attendance.findMany({
      where: {
        eventId: event.id,
        checkInAt: { not: null },
        checkOutAt: null,
        status: { in: ['EARLY_LEAVE', 'LATE_AND_EARLY_LEAVE'] },
      },
      select: { memberId: true },
    });
    return {
      memberIds: rows.map((r) => r.memberId),
      message: {
        title: '퇴장 버튼을 눌러 주세요',
        body: `${event.title} 모임이 끝났어요. ${CHECK_OUT_CLOSE_AFTER_MIN}분 안에 누르지 않으면 조퇴로 남아요.`,
        url: `/schedule/${event.id}`,
      },
    };
  }

  /** 알림 예약에 실패해도 일정 저장은 성공으로 둔다. */
  private async safely(work: () => Promise<void>) {
    try {
      await work();
    } catch (error) {
      this.logger.error(`출석 알림 예약 실패 (${error instanceof Error ? error.name : 'Error'})`);
    }
  }
}

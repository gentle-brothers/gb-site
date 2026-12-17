import { Injectable, Logger } from '@nestjs/common';
import { isEventTarget, memberWindow, MemberStatus, NotificationJobType } from '@gentle-brothers/shared';
import type { NotificationJob, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationQueue, type NotificationPlan } from './notification-queue.js';
import { PushService } from './push.service.js';

type Target = Pick<NotificationJob, 'id' | 'type' | 'eventId' | 'dedupeKey'>;

const BATCH = 50;
const MAX_ATTEMPTS = 3;
/** 이 시간이 지나도 처리 중이면 멈춘 것으로 보고 다시 잡는다. */
const STALE_MS = 5 * 60_000;

type Result = { status: 'DONE' | 'CANCELED' } | { status: 'FAILED'; delivered: string[]; error: string };

/** runAt이 지난 작업을 처리한다. 같은 시각에 두 번 불려도 작업 하나는 한 곳에서만 잡는다. */
@Injectable()
export class NotificationRunner {
  private readonly logger = new Logger(NotificationRunner.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: NotificationQueue,
    private readonly push: PushService,
  ) {}

  async runDue(now: Date) {
    const summary = { done: 0, canceled: 0, failed: 0 };
    // 키가 없으면 작업을 건드리지 않는다. 키를 넣은 뒤에 나간다.
    if (!this.push.isConfigured()) return summary;

    const jobs = await this.prisma.notificationJob.findMany({
      where: {
        type: { in: this.queue.types() },
        OR: [
          { status: 'PENDING', runAt: { lte: now } },
          { status: 'PROCESSING', lockedAt: { lt: new Date(now.getTime() - STALE_MS) } },
        ],
      },
      orderBy: { runAt: 'asc' },
      take: BATCH,
    });

    for (const job of jobs) {
      // 조회한 뒤 다른 실행이 먼저 잡았으면 상태나 lockedAt이 달라져 0건이 된다.
      const { count } = await this.prisma.notificationJob.updateMany({
        where: { id: job.id, status: job.status, lockedAt: job.lockedAt },
        data: { status: 'PROCESSING', lockedAt: now, attempts: { increment: 1 } },
      });
      if (count === 0) continue;
      const result = await this.process(job).catch(
        (error: unknown): Result => ({
          status: 'FAILED',
          delivered: deliveredOf(job),
          // 메시지에는 구독 주소가 섞일 수 있어 종류만 남긴다.
          error: error instanceof Error ? error.name : 'Error',
        }),
      );
      await this.finish(job, now, result);
      summary[result.status === 'DONE' ? 'done' : result.status === 'CANCELED' ? 'canceled' : 'failed']++;
    }
    return summary;
  }

  /** 잡은 뒤에 다시 예약되거나 취소된 작업은 덮어쓰지 않는다(lockedAt이 다르다). */
  private async finish(job: NotificationJob, lockedAt: Date, result: Result) {
    const where = { id: job.id, status: 'PROCESSING' as const, lockedAt };
    if (result.status !== 'FAILED') {
      await this.prisma.notificationJob.updateMany({
        where,
        data: { status: result.status, lockedAt: null, finishedAt: new Date(), lastError: null },
      });
      return;
    }
    const retry = job.attempts + 1 < MAX_ATTEMPTS;
    this.logger.warn(`알림 작업 실패 ${job.type} ${job.id} (${result.error})`);
    await this.prisma.notificationJob.updateMany({
      where,
      data: {
        // runAt은 그대로 둬 다음 실행(1분 뒤)에 다시 잡는다. 이미 받은 기기는 건너뛴다.
        status: retry ? 'PENDING' : 'FAILED',
        lockedAt: null,
        finishedAt: retry ? null : new Date(),
        lastError: result.error,
        payload: { ...(job.payload as Prisma.JsonObject), delivered: result.delivered },
      },
    });
  }

  private async process(job: NotificationJob): Promise<Result> {
    const plan = await this.queue.handler(job.type)!(job);
    if (!plan) return { status: 'CANCELED' };
    const delivered = deliveredOf(job);
    const results = await this.deliver(job, plan, delivered);
    if (results.every((r) => r.result !== 'failed')) return { status: 'DONE' };
    return {
      status: 'FAILED',
      delivered: [...delivered, ...results.filter((r) => r.result === 'sent').map((r) => r.id)],
      error: 'PUSH_FAILED',
    };
  }

  /** 받을 수 있는 단원의 기기에 보낸다. 큐를 거치지 않는 직접 발송도 이것을 쓴다. */
  async deliver(
    job: Target,
    plan: NonNullable<NotificationPlan>,
    skip: string[] = [],
  ): Promise<{ id: string; memberId: string; result: 'sent' | 'gone' | 'failed' }[]> {
    const memberIds = await this.recipients(job, plan.memberIds);
    const subscriptions = await this.prisma.pushSubscription.findMany({
      where: { memberId: { in: memberIds }, id: { notIn: skip } },
    });
    const message = { ...plan.message, tag: job.dedupeKey ?? job.id };
    return Promise.all(
      subscriptions.map(async (s) => ({ id: s.id, memberId: s.memberId, result: await this.push.send(s, message) })),
    );
  }

  /**
   * 보내는 시점에 받을 수 있는 단원만 남긴다. 휴단, 탈단은 빼고, 일정 알림은 대상이 아닌 단원도 뺀다.
   * 가입 처리 알림만 승인 전 신청자(와 병합된 휴단 단원)에게도 간다.
   */
  private async recipients(job: Target, memberIds: string[]) {
    const statuses =
      job.type === NotificationJobType.SIGNUP_DECIDED
        ? [MemberStatus.PENDING, MemberStatus.ACTIVE, MemberStatus.ON_LEAVE]
        : [MemberStatus.ACTIVE];
    const members = await this.prisma.member.findMany({
      where: { id: { in: memberIds }, mergedIntoId: null, status: { in: statuses } },
      select: { id: true, partId: true, status: true, memberType: true },
    });
    if (!job.eventId) return members.map((m) => m.id);

    const event = await this.prisma.event.findUnique({
      where: { id: job.eventId },
      include: {
        targetParts: { select: { partId: true } },
        segmentParts: { select: { partId: true, segment: true } },
      },
    });
    if (!event) return [];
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
    const target = {
      type: event.type,
      targetScope: event.targetScope,
      partIds: event.targetParts.map((t) => t.partId),
    };
    return members
      .filter((m) => isEventTarget(target, m) && memberWindow(time, m.partId) !== null)
      .map((m) => m.id);
  }
}

/** 지난 시도에서 이미 받은 기기 */
function deliveredOf(job: NotificationJob): string[] {
  return (job.payload as { delivered?: string[] }).delivered ?? [];
}

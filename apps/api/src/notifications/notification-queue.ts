import { Injectable } from '@nestjs/common';
import type { NotificationJobType, PushMessage } from '@gentle-brothers/shared';
import type { NotificationJob, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** 누구에게 무엇을 보낼지. 보낼 이유가 없어졌으면 null */
export type NotificationPlan = { memberIds: string[]; message: Omit<PushMessage, 'tag'> } | null;

/** 작업 유형별로 보내는 시점의 대상과 문구를 만든다. (예: 그때까지 투표하지 않은 단원) */
export type NotificationHandler = (job: NotificationJob) => Promise<NotificationPlan>;

export interface ScheduleInput {
  type: NotificationJobType;
  runAt: Date;
  /** 같은 알림이면 같은 값. 예: `VOTE_REMINDER:<eventId>:3d` */
  dedupeKey: string;
  eventId?: string;
  /** id만 담는다. 개인정보는 넣지 않는다. */
  payload?: Record<string, string>;
}

/** 예약 알림 큐. 알림을 만드는 기능은 handler를 등록하고 여기에 예약한다. */
@Injectable()
export class NotificationQueue {
  private readonly handlers = new Map<NotificationJobType, NotificationHandler>();

  constructor(private readonly prisma: PrismaService) {}

  register(type: NotificationJobType, handler: NotificationHandler) {
    this.handlers.set(type, handler);
  }

  handler(type: NotificationJobType) {
    return this.handlers.get(type);
  }

  types() {
    return [...this.handlers.keys()];
  }

  /**
   * 예약한다. 같은 키가 같은 시각으로 있으면 그대로 두고(이미 보냈으면 다시 보내지 않는다),
   * 시각이 바뀌었거나 취소했던 것이면 다시 예약한다.
   */
  async schedule({ type, runAt, dedupeKey, eventId, payload = {} }: ScheduleInput, db: Prisma.TransactionClient = this.prisma) {
    const current = await db.notificationJob.findUnique({ where: { dedupeKey } });
    if (current && current.status !== 'CANCELED' && current.runAt.getTime() === runAt.getTime()) return;
    const data = { type, runAt, eventId: eventId ?? null, payload };
    await db.notificationJob.upsert({
      where: { dedupeKey },
      create: { dedupeKey, ...data },
      update: { ...data, status: 'PENDING', attempts: 0, lockedAt: null, finishedAt: null, lastError: null },
    });
  }

  /** 새로 만든 일정의 알림을 한 번에 예약한다. */
  async scheduleNew(inputs: ScheduleInput[], db: Prisma.TransactionClient = this.prisma) {
    if (!inputs.length) return;
    await db.notificationJob.createMany({
      data: inputs.map(({ payload = {}, ...input }) => ({ ...input, payload })),
      skipDuplicates: true,
    });
  }

  /**
   * 아직 시각이 안 된 일정 알림을 취소한다. 시각이 지나 처리를 기다리는 작업은 그대로 두고, 보낼지는 handler가 판단한다.
   * 일정을 지우면 작업은 함께 지워져 부를 필요가 없다.
   */
  async cancelForEvent(eventId: string, types: NotificationJobType[], db: Prisma.TransactionClient = this.prisma) {
    await db.notificationJob.updateMany({
      where: { eventId, type: { in: types }, status: { in: ['PENDING', 'PROCESSING'] }, runAt: { gt: new Date() } },
      data: { status: 'CANCELED', lockedAt: null, finishedAt: new Date() },
    });
  }
}

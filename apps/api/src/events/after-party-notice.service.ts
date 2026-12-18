import { Injectable, OnModuleInit } from '@nestjs/common';
import { NotificationQueue, type NotificationPlan } from '../notifications/notification-queue.js';
import type { NotificationJob } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { targetMembersWhere } from './event-access.js';

const CLOCK = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** 뒤풀이 시작 시각에 참석자에게 오픈채팅방을 안내한다. 직접 다시 보내기는 AfterPartyService가 한다. */
@Injectable()
export class AfterPartyNoticeService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: NotificationQueue,
  ) {}

  onModuleInit() {
    this.queue.register('AFTER_PARTY_START', (job) => this.plan(job));
  }

  /** 뒤풀이를 만들거나 고친 뒤 부른다. 시작 시각에 맞춰 예약하고, 뒤풀이를 없앴으면 취소한다. */
  async sync(eventId: string, startsAt: Date | null) {
    try {
      if (!startsAt) return await this.queue.cancelForEvent(eventId, ['AFTER_PARTY_START']);
      if (startsAt <= new Date()) return;
      await this.queue.schedule({
        type: 'AFTER_PARTY_START',
        runAt: startsAt,
        dedupeKey: `AFTER_PARTY_START:${eventId}`,
        eventId,
      });
    } catch {
      // 알림 예약에 실패해도 일정 저장은 성공으로 둔다.
    }
  }

  /** 보내는 시점에 링크가 있어야 하고, 그때 참석으로 응답한 대상 단원에게만 간다. */
  private async plan(job: NotificationJob): Promise<NotificationPlan> {
    const event = await this.prisma.event.findUnique({
      where: { id: job.eventId! },
      include: { targetParts: { select: { partId: true } }, afterParty: true },
    });
    const party = event?.afterParty;
    if (!event || !party?.chatUrl) return null;
    const members = await this.prisma.member.findMany({
      where: {
        ...targetMembersWhere({ type: event.type, targetScope: event.targetScope, partIds: event.targetParts.map((t) => t.partId) }),
        afterPartyResponses: { some: { eventId: event.id, attending: true } },
      },
      select: { id: true },
    });
    return {
      memberIds: members.map((m) => m.id),
      message: {
        title: '뒤풀이가 시작돼요',
        body: `${CLOCK.format(party.startsAt)}${party.placeName ? ` · ${party.placeName}` : ''}\n눌러서 채팅방에 들어오세요`,
        url: `/schedule/${event.id}`,
        chatUrl: party.chatUrl,
      },
    };
  }
}

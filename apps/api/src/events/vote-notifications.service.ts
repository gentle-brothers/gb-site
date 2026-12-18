import {
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  ApiErrorCode,
  EventType,
  isAllDay,
  type PushMessage,
  VOTE_NUDGE_COOLDOWN_MIN,
  type VoteNudgeResult,
} from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import type { NotificationJob } from '../generated/prisma/client.js';
import { NotificationQueue, type NotificationPlan, type ScheduleInput } from '../notifications/notification-queue.js';
import { NotificationRunner } from '../notifications/notification-runner.js';
import { PushService } from '../notifications/push.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { responseDeadline } from './after-party.deadline.js';
import { isStaff, leadingPartId, targetMembersWhere } from './event-access.js';

const DAY = 24 * 3600_000;
/** 시작 며칠 전에 미투표자에게 다시 알리는지 */
const REMIND_DAYS = [3, 1];

const NOUN: Record<EventType, { name: string; subject: string }> = {
  REHEARSAL: { name: '연습', subject: '연습이' },
  CONCERT: { name: '공연', subject: '공연이' },
  MT: { name: 'MT', subject: 'MT가' },
  ETC: { name: '모임', subject: '모임이' },
};

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', ...options });
const DATE = format({ month: 'long', day: 'numeric' });
const DAY_TIME = format({ month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const DAY_ONLY = format({ month: 'long', day: 'numeric', weekday: 'short' });
/** 종일 일정은 0시에 시작해, 사전 알림을 이 시각(시)에 보낸다. */
const ALL_DAY_REMIND_HOUR = 9;
const CLOCK = format({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

interface Scheduled {
  id: string;
  startsAt: Date;
  endsAt: Date;
}

const allDay = (event: { startsAt: Date; endsAt: Date }) =>
  isAllDay({ startsAt: event.startsAt.toISOString(), endsAt: event.endsAt.toISOString() });

export type NudgeType = 'VOTE_NUDGE' | 'AFTER_PARTY_NUDGE' | 'AFTER_PARTY_CHAT_NUDGE';

interface PartyTarget {
  id: string;
  type: EventType;
  targetScope: 'ALL' | 'PARTS';
  targetParts: { partId: string }[];
}

interface Nudgeable {
  id: string;
  targetScope: 'ALL' | 'PARTS';
  createdById: string;
}

/** 운영진, 또는 파트 일정을 만든 파트 담당 */
export const canNudge = (user: AuthUser, event: Nudgeable) =>
  isStaff(user) ||
  (event.targetScope === 'PARTS' && event.createdById === user.id && leadingPartId(user) !== null);

/** 참석 투표 알림 (#62): 등록 직후, 시작 3일·1일 전 미투표자, 직접 발송 */
@Injectable()
export class VoteNotificationsService implements OnModuleInit {
  private readonly logger = new Logger(VoteNotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: NotificationQueue,
    private readonly runner: NotificationRunner,
    private readonly push: PushService,
  ) {}

  onModuleInit() {
    this.queue.register('EVENT_CREATED', (job) => this.createdPlan(job));
    this.queue.register('VOTE_REMINDER', (job) => this.reminderPlan(job));
  }

  /**
   * 새 일정의 알림 예약. 일괄 등록은 등록 알림 하나로 묶는다.
   * 일정을 만드는 중이면 서버가 이미 깨어 있으므로, 스케줄러를 기다리지 않고 등록 알림을 바로 보낸다.
   * Cloud Run은 응답을 보낸 뒤 CPU를 줄이므로 요청 안에서 끝까지 기다린다.
   */
  async created(events: Scheduled[]) {
    await this.safely(async () => {
      const now = new Date();
      const upcoming = events.filter((e) => e.startsAt > now);
      const [first] = upcoming;
      if (!first) return;
      const single = upcoming.length === 1;
      await this.queue.scheduleNew([
        {
          type: 'EVENT_CREATED',
          runAt: now,
          dedupeKey: `EVENT_CREATED:${first.id}`,
          ...(single ? { eventId: first.id } : {}),
          payload: { eventIds: upcoming.map((e) => e.id).join() },
        },
        ...upcoming.flatMap((event) => this.reminders(event, now)),
      ]);
      const summary = await this.runner.runDue(now);
      this.logger.log(`등록 알림 즉시 처리 (완료 ${summary.done}, 취소 ${summary.canceled}, 실패 ${summary.failed})`);
    });
  }

  /** 시작 시각이 바뀌면 다시 잡는다. 대상 변경은 보내는 시점에 판단한다. */
  async rescheduled(event: Scheduled) {
    await this.safely(async () => {
      await this.queue.cancelForEvent(event.id, ['VOTE_REMINDER']);
      for (const reminder of this.reminders(event, new Date())) await this.queue.schedule(reminder);
    });
  }

  /** 일정 상세의 버튼 상태 */
  async status(user: AuthUser, event: Nudgeable): Promise<{ last: VoteNudgeResult | null } | null> {
    if (!canNudge(user, event)) return null;
    const job = await this.prisma.notificationJob.findUnique({ where: { dedupeKey: `VOTE_NUDGE:${event.id}` } });
    if (!job) return { last: null };
    const { total = 0, reached = 0 } = job.payload as { total?: number; reached?: number };
    return { last: { sentAt: job.runAt.toISOString(), total, reached } };
  }

  async nudge(user: AuthUser, eventId: string): Promise<VoteNudgeResult> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: { targetParts: { select: { partId: true } } },
    });
    if (!event) throw new NotFoundException('일정을 찾을 수 없어요');
    if (!canNudge(user, event)) {
      throw new ForbiddenException({ code: ApiErrorCode.ROLE_REQUIRED, message: '알림을 보낼 권한이 없어요' });
    }
    const now = new Date();
    if (event.startsAt <= now) {
      throw new UnprocessableEntityException({ code: ApiErrorCode.VOTE_CLOSED, message: '일정이 시작돼 투표가 마감됐어요' });
    }
    if (!this.push.isConfigured()) throw new ServiceUnavailableException('아직 알림을 보낼 수 없어요');

    return this.sendNudge('VOTE_NUDGE', eventId, now, await this.nonVoters(event), {
      title: '참석 투표를 기다리고 있어요',
      body: this.describe(event),
      url: `/schedule/${eventId}`,
    });
  }

  /** 뒤풀이 알림 버튼의 상태. 자동 알림은 없고 직접 보내기만 한다. */
  async partyStatus(user: AuthUser, event: Nudgeable & PartyTarget & { afterParty: { startsAt: Date } | null }) {
    if (!canNudge(user, event) || !event.afterParty || new Date() >= responseDeadline(event.afterParty.startsAt)) {
      return null;
    }
    const [job, waiting] = await Promise.all([
      this.prisma.notificationJob.findUnique({ where: { dedupeKey: `AFTER_PARTY_NUDGE:${event.id}` } }),
      this.partyWaiting(event),
    ]);
    const { total = 0, reached = 0 } = (job?.payload ?? {}) as { total?: number; reached?: number };
    return { last: job ? { sentAt: job.runAt.toISOString(), total, reached } : null, waiting: waiting.length };
  }

  /** 모임 대상 중 뒤풀이에 아직 응답하지 않은 단원에게 보낸다. */
  async partyNudge(user: AuthUser, eventId: string): Promise<VoteNudgeResult> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: { targetParts: { select: { partId: true } }, afterParty: true },
    });
    if (!event?.afterParty) throw new NotFoundException('뒤풀이를 찾을 수 없어요');
    if (!canNudge(user, event)) {
      throw new ForbiddenException({ code: ApiErrorCode.ROLE_REQUIRED, message: '알림을 보낼 권한이 없어요' });
    }
    const now = new Date();
    if (now >= responseDeadline(event.afterParty.startsAt)) {
      throw new UnprocessableEntityException({ code: ApiErrorCode.VOTE_CLOSED, message: '뒤풀이 날이 지났어요' });
    }
    return this.sendNudge('AFTER_PARTY_NUDGE', event.id, now, await this.partyWaiting(event), {
      title: '뒤풀이에 오시나요?',
      body: this.describe(event),
      url: `/schedule/${eventId}`,
    });
  }

  private async partyWaiting(event: PartyTarget) {
    const members = await this.prisma.member.findMany({
      where: { ...targetMembersWhere(this.target(event)), afterPartyResponses: { none: { eventId: event.id } } },
      select: { id: true },
    });
    return members.map((m) => m.id);
  }

  /** 지난 직접 발송의 결과 */
  async lastSent(type: NudgeType, eventId: string): Promise<VoteNudgeResult | null> {
    const job = await this.prisma.notificationJob.findUnique({ where: { dedupeKey: `${type}:${eventId}` } });
    if (!job) return null;
    const { total = 0, reached = 0 } = job.payload as { total?: number; reached?: number };
    return { sentAt: job.runAt.toISOString(), total, reached };
  }

  /** 직접 발송. 1시간에 한 번만 통과하고 결과를 남긴다. */
  async sendNudge(
    type: NudgeType,
    eventId: string,
    now: Date,
    memberIds: string[],
    message: Omit<PushMessage, 'tag'>,
  ): Promise<VoteNudgeResult> {
    if (!this.push.isConfigured()) throw new ServiceUnavailableException('아직 알림을 보낼 수 없어요');
    const job = await this.claim(type, eventId, now);
    const results = await this.runner.deliver(job, { memberIds, message });
    const reached = new Set(results.filter((r) => r.result === 'sent').map((r) => r.memberId)).size;
    const total = memberIds.length;
    await this.prisma.notificationJob.update({ where: { id: job.id }, data: { payload: { total, reached } } });
    return { sentAt: now.toISOString(), total, reached };
  }

  /** 일정당 한 행을 두고 시각을 옮긴다. 동시에 눌러도 한 번만 통과한다. */
  private async claim(type: NudgeType, eventId: string, now: Date): Promise<NotificationJob> {
    const dedupeKey = `${type}:${eventId}`;
    const { count } = await this.prisma.notificationJob.updateMany({
      where: { dedupeKey, runAt: { lte: new Date(now.getTime() - VOTE_NUDGE_COOLDOWN_MIN * 60_000) } },
      data: { runAt: now, finishedAt: now, payload: {} },
    });
    if (count === 0) {
      const created = await this.prisma.notificationJob.createMany({
        // DONE이라 실행기가 가져가지 않는다.
        data: [{ type, dedupeKey, eventId, runAt: now, finishedAt: now, status: 'DONE', payload: {} }],
        skipDuplicates: true,
      });
      if (created.count === 0) {
        const last = await this.prisma.notificationJob.findUniqueOrThrow({ where: { dedupeKey } });
        const next = CLOCK.format(new Date(last.runAt.getTime() + VOTE_NUDGE_COOLDOWN_MIN * 60_000));
        throw new HttpException({ message: `방금 보냈어요. ${next}부터 다시 보낼 수 있어요` }, 429);
      }
    }
    return this.prisma.notificationJob.findUniqueOrThrow({ where: { dedupeKey } });
  }

  private reminders(event: Scheduled, now: Date): ScheduleInput[] {
    const offset = allDay(event) ? ALL_DAY_REMIND_HOUR * 3600_000 : 0;
    return REMIND_DAYS.map((days) => ({
      type: 'VOTE_REMINDER' as const,
      runAt: new Date(event.startsAt.getTime() - days * DAY + offset),
      dedupeKey: `VOTE_REMINDER:${event.id}:${days}d`,
      eventId: event.id,
      payload: { days: String(days) },
    })).filter((r) => r.runAt > now);
  }

  private async createdPlan(job: NotificationJob): Promise<NotificationPlan> {
    const { eventIds } = job.payload as { eventIds: string };
    const events = await this.prisma.event.findMany({
      where: { id: { in: eventIds.split(',') }, startsAt: { gt: new Date() } },
      orderBy: { startsAt: 'asc' },
      include: { targetParts: { select: { partId: true } } },
    });
    const [first] = events;
    if (!first) return null;
    const members = await this.prisma.member.findMany({
      where: { OR: events.map((e) => targetMembersWhere(this.target(e))) },
      select: { id: true },
    });
    const memberIds = members.map((m) => m.id);
    if (events.length === 1) {
      return {
        memberIds,
        message: {
          title: `새 ${NOUN[first.type].subject} 등록됐어요`,
          body: `${this.describe(first)}. 참석 투표해 주세요.`,
          url: `/schedule/${first.id}`,
        },
      };
    }
    return {
      memberIds,
      message: {
        title: `새 연습 ${events.length}건이 등록됐어요`,
        body: `${DATE.format(first.startsAt)} ~ ${DATE.format(events.at(-1)!.startsAt)}. 참석 투표해 주세요.`,
        url: '/schedule',
      },
    };
  }

  private async reminderPlan(job: NotificationJob): Promise<NotificationPlan> {
    const event = await this.prisma.event.findUnique({
      where: { id: job.eventId! },
      include: { targetParts: { select: { partId: true } } },
    });
    if (!event || event.startsAt <= new Date()) return null;
    const { days } = job.payload as { days: string };
    const noun = NOUN[event.type].name;
    return {
      memberIds: await this.nonVoters(event),
      message: {
        title: days === '1' ? `내일 ${noun}, 아직 투표 전이에요` : `${days}일 뒤 ${noun}, 아직 투표 전이에요`,
        body: this.describe(event),
        url: `/schedule/${event.id}`,
      },
    };
  }

  private async nonVoters(event: Parameters<VoteNotificationsService['target']>[0] & { id: string }) {
    const members = await this.prisma.member.findMany({
      where: { ...targetMembersWhere(this.target(event)), votes: { none: { eventId: event.id } } },
      select: { id: true },
    });
    return members.map((m) => m.id);
  }

  private target(event: { type: EventType; targetScope: 'ALL' | 'PARTS'; targetParts: { partId: string }[] }) {
    return { type: event.type, targetScope: event.targetScope, partIds: event.targetParts.map((t) => t.partId) };
  }

  describe(event: { title: string; startsAt: Date; endsAt: Date }) {
    const when = allDay(event) ? `${DAY_ONLY.format(event.startsAt)} 종일` : DAY_TIME.format(event.startsAt);
    return `${when} · ${event.title}`;
  }

  /** 알림 예약에 실패해도 일정 저장은 성공으로 둔다. */
  private async safely(work: () => Promise<void>) {
    try {
      await work();
    } catch (error) {
      this.logger.error(`알림 예약 실패 (${error instanceof Error ? error.name : 'Error'})`);
    }
  }
}

import { ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ApiErrorCode, isEventTarget, type AfterPartyStatus, type EventType, type VoteNudgeResult } from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { responseDeadline } from './after-party.deadline.js';
import { rehearsalOnly, targetMembersWhere } from './event-access.js';
import { canNudge, VoteNotificationsService } from './vote-notifications.service.js';

interface PartyEvent {
  id: string;
  type: EventType;
  targetScope: 'ALL' | 'PARTS';
  createdById: string;
  targetParts: { partId: string }[];
  afterParty: { startsAt: Date; chatUrl: string | null } | null;
}

/** 오픈채팅방 링크는 일정 담당이나 참석으로 응답한 대상 단원에게만 내려준다. */
export const withChatUrl = <T extends { chatUrl: string | null }>(party: T | null, canSee: boolean) =>
  party && !canSee ? { ...party, chatUrl: null } : party;

/** 뒤풀이 참석 응답 (EVT-02). 모임 참석 투표와 별도다. */
@Injectable()
export class AfterPartyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notices: VoteNotificationsService,
  ) {}

  async status(user: AuthUser, event: PartyEvent, isTarget: boolean): Promise<AfterPartyStatus> {
    const members = targetMembersWhere({
      type: event.type,
      targetScope: event.targetScope,
      partIds: event.targetParts.map((t) => t.partId),
    });
    const manager = canNudge(user, event);
    const [rows, mine, nudge, clicks, lastChat] = await Promise.all([
      this.prisma.afterPartyResponse.findMany({
        where: { eventId: event.id, member: members },
        orderBy: [{ respondedAt: 'asc' }, { id: 'asc' }],
        select: { memberId: true, attending: true, member: { select: { name: true, part: { select: { name: true } } } } },
      }),
      this.prisma.afterPartyResponse.findUnique({
        where: { eventId_memberId: { eventId: event.id, memberId: user.id } },
        select: { attending: true },
      }),
      this.notices.partyStatus(user, event),
      manager && event.afterParty?.chatUrl
        ? this.prisma.afterPartyChatClick.findMany({ where: { eventId: event.id }, select: { memberId: true } })
        : null,
      manager && event.afterParty?.chatUrl ? this.notices.lastSent('AFTER_PARTY_CHAT_NUDGE', event.id) : null,
    ]);
    const attending = rows.filter((r) => r.attending);
    const clicked = new Set((clicks ?? []).map((c) => c.memberId));
    const notClicked = attending.filter((r) => !clicked.has(r.memberId));
    return {
      myResponse: mine?.attending ?? null,
      canRespond: isTarget && Date.now() < responseDeadline(event.afterParty!.startsAt).getTime(),
      attendees: rows
        .filter((r) => r.attending)
        .map((r) => ({ name: r.member.name, partName: r.member.part?.name ?? null, isMe: r.memberId === user.id })),
      absent: rows.filter((r) => !r.attending).length,
      nudge,
      chat: clicks
        ? {
            // 누른 뒤 불참으로 바꾼 사람은 세지 않는다.
            clicked: attending.length - notClicked.length,
            notClicked: notClicked.map((r) => ({ name: r.member.name, partName: r.member.part?.name ?? null })),
            last: lastChat,
          }
        : null,
    };
  }

  async respond(user: AuthUser, eventId: string, attending: boolean): Promise<void> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { type: true, targetScope: true, targetParts: { select: { partId: true } }, afterParty: true },
    });
    if (!event?.afterParty) throw new NotFoundException('뒤풀이를 찾을 수 없어요');
    if (rehearsalOnly(user) && event.type !== 'REHEARSAL') {
      throw new ForbiddenException({ code: ApiErrorCode.MEMBER_NOT_REGULAR, message: '정단원이 되면 볼 수 있어요' });
    }
    if (!isEventTarget({ ...event, partIds: event.targetParts.map((t) => t.partId) }, user)) {
      throw new ForbiddenException({ code: ApiErrorCode.EVENT_NOT_TARGET, message: '이 일정의 대상이 아니에요' });
    }
    if (Date.now() >= responseDeadline(event.afterParty.startsAt).getTime()) {
      throw new UnprocessableEntityException({ code: ApiErrorCode.VOTE_CLOSED, message: '뒤풀이 날이 지나 바꿀 수 없어요' });
    }
    const key = { eventId_memberId: { eventId, memberId: user.id } };
    const current = await this.prisma.afterPartyResponse.findUnique({ where: key, select: { attending: true } });
    // 같은 답을 다시 보내면 순서가 밀리지 않게 그대로 둔다.
    if (current?.attending === attending) return;
    await this.prisma.afterPartyResponse.upsert({
      where: key,
      create: { eventId, memberId: user.id, attending },
      update: { attending, respondedAt: new Date() },
    });
  }

  /** 오픈채팅방 링크를 눌렀다는 기록. 참석으로 응답한 대상 단원만, 처음 누른 시각 하나만 남긴다. */
  async recordChatClick(user: AuthUser, eventId: string): Promise<void> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { type: true, targetScope: true, targetParts: { select: { partId: true } }, afterParty: true },
    });
    if (!event?.afterParty?.chatUrl) throw new NotFoundException('채팅방을 찾을 수 없어요');
    const mine = await this.prisma.afterPartyResponse.findUnique({
      where: { eventId_memberId: { eventId, memberId: user.id } },
      select: { attending: true },
    });
    if (!mine?.attending || !isEventTarget({ ...event, partIds: event.targetParts.map((t) => t.partId) }, user)) {
      throw new ForbiddenException({ code: ApiErrorCode.EVENT_NOT_TARGET, message: '뒤풀이에 참석한 단원만 볼 수 있어요' });
    }
    await this.prisma.afterPartyChatClick.upsert({
      where: { eventId_memberId: { eventId, memberId: user.id } },
      create: { eventId, memberId: user.id },
      update: {},
    });
  }

  /** 아직 링크를 누르지 않은 참석자에게 알림을 다시 보낸다. 권한과 제한은 다른 직접 발송과 같다. */
  async nudgeChat(user: AuthUser, eventId: string): Promise<VoteNudgeResult> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: { targetParts: { select: { partId: true } }, afterParty: true },
    });
    if (!event?.afterParty) throw new NotFoundException('뒤풀이를 찾을 수 없어요');
    if (!canNudge(user, event)) {
      throw new ForbiddenException({ code: ApiErrorCode.ROLE_REQUIRED, message: '알림을 보낼 권한이 없어요' });
    }
    if (!event.afterParty.chatUrl) {
      throw new UnprocessableEntityException({ code: ApiErrorCode.VALIDATION_FAILED, message: '채팅방 링크를 먼저 넣어 주세요' });
    }
    const now = new Date();
    if (now >= responseDeadline(event.afterParty.startsAt)) {
      throw new UnprocessableEntityException({ code: ApiErrorCode.VOTE_CLOSED, message: '뒤풀이 날이 지났어요' });
    }
    const members = await this.prisma.member.findMany({
      where: {
        ...targetMembersWhere({ type: event.type, targetScope: event.targetScope, partIds: event.targetParts.map((t) => t.partId) }),
        afterPartyResponses: { some: { eventId, attending: true } },
        afterPartyChatClicks: { none: { eventId } },
      },
      select: { id: true },
    });
    return this.notices.sendNudge('AFTER_PARTY_CHAT_NUDGE', eventId, now, members.map((m) => m.id), {
      title: '뒤풀이 채팅방에 들어와 주세요',
      body: this.notices.describe(event),
      url: `/schedule/${eventId}`,
      chatUrl: event.afterParty.chatUrl,
    });
  }

  /** 일정 등록 화면에서 다시 고를 수 있는 지난 링크. 같은 링크는 한 번만, 최근 순 */
  async recentLinks(): Promise<{ url: string; label: string }[]> {
    const rows = await this.prisma.afterParty.findMany({
      where: { chatUrl: { not: null } },
      orderBy: { startsAt: 'desc' },
      take: 20,
      select: { chatUrl: true, startsAt: true, placeName: true },
    });
    const day = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' });
    const seen = new Set<string>();
    return rows
      .filter((r) => !seen.has(r.chatUrl!) && seen.add(r.chatUrl!))
      .slice(0, 3)
      .map((r) => ({ url: r.chatUrl!, label: `${day.format(r.startsAt)} 뒤풀이${r.placeName ? ` · ${r.placeName}` : ''}` }));
  }
}

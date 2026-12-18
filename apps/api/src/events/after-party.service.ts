import { ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ApiErrorCode, isEventTarget, type AfterPartyStatus, type EventType } from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { responseDeadline } from './after-party.deadline.js';
import { rehearsalOnly, targetMembersWhere } from './event-access.js';
import { VoteNotificationsService } from './vote-notifications.service.js';

interface PartyEvent {
  id: string;
  type: EventType;
  targetScope: 'ALL' | 'PARTS';
  createdById: string;
  targetParts: { partId: string }[];
  afterParty: { startsAt: Date } | null;
}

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
    const [rows, mine, nudge] = await Promise.all([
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
    ]);
    return {
      myResponse: mine?.attending ?? null,
      canRespond: isTarget && Date.now() < responseDeadline(event.afterParty!.startsAt).getTime(),
      attendees: rows
        .filter((r) => r.attending)
        .map((r) => ({ name: r.member.name, partName: r.member.part?.name ?? null, isMe: r.memberId === user.id })),
      absent: rows.filter((r) => !r.attending).length,
      nudge,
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
}

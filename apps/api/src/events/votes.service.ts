import { ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import {
  ApiErrorCode,
  isEventTarget,
  type PartSection,
  type VoteInput,
  type VoteRoster,
} from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { rehearsalOnly, targetMembersWhere } from './event-access.js';

/** 참석 투표 (EVT-02). 일정당 한 사람에 한 건이고, 시작 전까지 바꿀 수 있다. */
@Injectable()
export class VotesService {
  constructor(private readonly prisma: PrismaService) {}

  async vote(user: AuthUser, eventId: string, { response }: VoteInput): Promise<void> {
    const event = await this.find(user, eventId);
    if (!isEventTarget(event, user)) {
      throw new ForbiddenException({
        code: ApiErrorCode.EVENT_NOT_TARGET,
        message: '이 일정의 대상이 아니에요',
      });
    }
    if (event.startsAt.getTime() <= Date.now()) {
      throw new UnprocessableEntityException({
        code: ApiErrorCode.VOTE_CLOSED,
        message: '일정이 시작돼 투표가 마감됐어요',
      });
    }
    await this.prisma.vote.upsert({
      where: { eventId_memberId: { eventId, memberId: user.id } },
      create: { eventId, memberId: user.id, response },
      update: { response, respondedAt: new Date() },
    });
  }

  /** 대상 단원 전원의 응답. 단원 누구나 이름을 본다. 이름과 파트 밖의 정보는 내려주지 않는다. */
  async roster(user: AuthUser, eventId: string): Promise<VoteRoster> {
    const event = await this.find(user, eventId);
    const members = await this.prisma.member.findMany({
      where: targetMembersWhere(event),
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        partId: true,
        votes: { where: { eventId }, select: { response: true } },
      },
    });
    const parts = await this.prisma.part.findMany({
      where: { id: { in: [...new Set(members.flatMap((m) => m.partId ?? []))] } },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, name: true, abbreviation: true, section: true },
    });
    return {
      parts: parts.map((p) => ({ ...p, section: p.section as PartSection | null })),
      members: members.map(({ votes, ...m }) => ({ ...m, response: votes[0]?.response ?? null })),
    };
  }

  private async find(user: AuthUser, id: string) {
    const row = await this.prisma.event.findUnique({
      where: { id },
      select: {
        type: true,
        targetScope: true,
        startsAt: true,
        targetParts: { select: { partId: true } },
      },
    });
    if (!row) throw new NotFoundException('일정을 찾을 수 없어요');
    if (rehearsalOnly(user) && row.type !== 'REHEARSAL') {
      throw new ForbiddenException({
        code: ApiErrorCode.MEMBER_NOT_REGULAR,
        message: '정단원이 되면 볼 수 있어요',
      });
    }
    return { ...row, partIds: row.targetParts.map((t) => t.partId) };
  }
}

import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ApiErrorCode,
  AttendanceStatus,
  countsForAttendance,
  isEventTarget,
  memberWindow,
  recordsAttendance,
  type EventAttendanceDto,
  type PartSection,
} from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import { attendanceViewScope, leadingPartId } from '../events/event-access.js';
import { memberStateAt } from '../members/member-state-log.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AttendanceRosterService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 대상 단원 전원의 투표와 출석. 대상은 모임 때의 상태와 신분, 지금 파트로 판단하고(내 출석 기록과 같다),
   * 기록이 있는 단원은 늘 넣는다. 이름과 파트 밖의 개인정보는 내려주지 않는다.
   */
  async find(user: AuthUser, eventId: string): Promise<EventAttendanceDto> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: {
        targetParts: { select: { partId: true } },
        segmentParts: { select: { partId: true, segment: true } },
      },
    });
    if (!event) throw new NotFoundException('일정을 찾을 수 없어요');
    const target = {
      type: event.type,
      targetScope: event.targetScope,
      partIds: event.targetParts.map((t) => t.partId),
    };
    const scope = attendanceViewScope(user, { ...target, createdById: event.createdById });
    if (!scope) {
      throw new ForbiddenException({ code: ApiErrorCode.ROLE_REQUIRED, message: '출석 현황을 볼 권한이 없어요' });
    }
    if (!recordsAttendance(event)) {
      throw new ForbiddenException({ code: ApiErrorCode.EVENT_NOT_TARGET, message: '입장을 받지 않는 일정이에요' });
    }

    const recorded = { attendances: { some: { eventId } } };
    const rows = await this.prisma.member.findMany({
      where: {
        mergedIntoId: null,
        ...(scope === 'MY_PART' ? { partId: leadingPartId(user) } : {}),
        // 모임 뒤에 등록한 단원은 그 모임의 대상이 아니다.
        OR: [{ createdAt: { lte: event.startsAt } }, recorded],
      },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        partId: true,
        status: true,
        memberType: true,
        votes: { where: { eventId }, select: { response: true } },
        attendances: { where: { eventId }, select: { status: true, checkInAt: true, checkOutAt: true } },
        stateLogs: {
          where: { createdAt: { gt: event.startsAt } },
          orderBy: { createdAt: 'asc' },
          select: { fromStatus: true, fromMemberType: true, createdAt: true },
        },
      },
    });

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
    const members = rows.flatMap((member) => {
      const record = member.attendances[0];
      const window = memberWindow(time, member.partId);
      const state = memberStateAt(member.stateLogs, member, event.startsAt);
      if (!record && (!window || !isEventTarget(target, { ...state, partId: member.partId }))) return [];
      return [
        {
          id: member.id,
          name: member.name,
          partId: member.partId,
          response: member.votes[0]?.response ?? null,
          startsAt: window?.startsAt ?? time.startsAt,
          status: record?.status ?? AttendanceStatus.ABSENT,
          checkInAt: record?.checkInAt?.toISOString() ?? null,
          checkOutAt: record?.checkOutAt?.toISOString() ?? null,
        },
      ];
    });
    const parts = await this.prisma.part.findMany({
      where: { id: { in: [...new Set(members.flatMap((m) => m.partId ?? []))] } },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, name: true, abbreviation: true, section: true },
    });
    return {
      event: { id: event.id, title: event.title, startsAt: time.startsAt, endsAt: time.endsAt },
      scored: countsForAttendance(event),
      onlyMyPart: scope === 'MY_PART',
      parts: parts.map((p) => ({ ...p, section: p.section as PartSection | null })),
      members,
    };
  }
}

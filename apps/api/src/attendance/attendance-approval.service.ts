import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ApiErrorCode,
  AttendanceStatus,
  memberWindow,
  type AttendanceRequestItem,
  type AttendanceRequestListDto,
} from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import { assertPartAccess, isStaff } from '../common/part-access.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { calculateApprovedRequest } from './calculate-attendance.js';

/** 처리한 신청은 최근 것만 보여 준다. */
const DECIDED_LIMIT = 30;

const include = {
  decidedBy: { select: { name: true } },
  attendance: {
    include: {
      member: {
        select: {
          id: true, name: true, partId: true,
          part: { select: { name: true, sortOrder: true } },
        },
      },
      event: { include: { policy: true, segmentParts: { select: { partId: true, segment: true } } } },
    },
  },
} as const;

type Row = Prisma.AttendanceRequestGetPayload<{ include: typeof include }>;

/** 승인하면 정해지는 상태와 점수. 1부·2부 연습은 신청자의 파트 기준이다. */
function approved({ attendance }: Row) {
  const { event, member } = attendance;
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
  // 신청한 뒤 부 구성이 바뀌어 참석할 부가 없어졌으면 일정 전체를 기준으로 한다.
  const window = memberWindow(time, member.partId) ?? time;
  return calculateApprovedRequest(window, event.policy, attendance.checkInAt!, attendance.checkOutAt);
}

/** 임시 출석 승인 (PL-01). 파트장은 자기 파트, 운영진은 모든 파트. 본인 신청은 처리하지 못한다. */
@Injectable()
export class AttendanceApprovalService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: AuthUser): Promise<AttendanceRequestListDto> {
    const staff = isStaff(user);
    const scope = staff ? {} : { attendance: { member: { partId: user.partId! } } };
    const [pending, decided, leaders, part] = await Promise.all([
      this.prisma.attendanceRequest.findMany({
        where: { decision: null, ...scope },
        include,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.attendanceRequest.findMany({
        where: { decision: { not: null }, ...scope },
        include,
        orderBy: { decidedAt: 'desc' },
        take: DECIDED_LIMIT,
      }),
      this.prisma.member.findMany({
        where: { isPartLeader: true, status: 'ACTIVE', mergedIntoId: null, partId: { not: null } },
        select: { partId: true, name: true },
      }),
      staff ? null : this.prisma.part.findUnique({ where: { id: user.partId! }, select: { name: true } }),
    ]);
    const leaderOf = new Map(leaders.map((l) => [l.partId!, l.name]));
    const item = (row: Row): AttendanceRequestItem => {
      const { member, event } = row.attendance;
      return {
        id: row.id,
        member: {
          name: member.name,
          partId: member.partId,
          partName: member.part?.name ?? '',
          leaderName: (member.partId && leaderOf.get(member.partId)) || null,
        },
        event: { id: event.id, title: event.title, startsAt: event.startsAt.toISOString() },
        reason: row.reason,
        memo: row.memo,
        requestedAt: row.createdAt.toISOString(),
        status: row.decision ? row.attendance.status : approved(row).status,
        canDecide: !row.decision && member.id !== user.id,
        decision: row.decision,
        decidedByName: row.decidedBy?.name ?? null,
        decidedAt: row.decidedAt?.toISOString() ?? null,
      };
    };
    return { allParts: staff, partName: part?.name ?? null, pending: pending.map(item), decided: decided.map(item) };
  }

  async decide(user: AuthUser, id: string, decision: 'APPROVED' | 'REJECTED'): Promise<string> {
    const row = await this.prisma.attendanceRequest.findUnique({ where: { id }, include });
    if (!row) throw new NotFoundException('신청을 찾을 수 없어요');
    const { attendance } = row;
    assertPartAccess(user, attendance.member.partId);
    if (attendance.member.id === user.id) {
      throw new ForbiddenException({ code: ApiErrorCode.ROLE_REQUIRED, message: '내 신청은 처리할 수 없어요' });
    }

    const result =
      decision === 'APPROVED' ? approved(row) : { status: AttendanceStatus.REJECTED, score: null };
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      // 둘이 동시에 눌러도 한 번만 처리된다.
      const { count } = await tx.attendanceRequest.updateMany({
        where: { id, decision: null },
        data: { decision, decidedById: user.id, decidedAt: now },
      });
      if (count === 0) {
        throw new ConflictException({ code: ApiErrorCode.ATTENDANCE_REQUEST_DECIDED, message: '이미 처리한 신청이에요' });
      }
      await tx.attendance.update({ where: { id: attendance.id }, data: result });
      await tx.attendanceLog.create({
        data: {
          attendanceId: attendance.id,
          changedById: user.id,
          fromStatus: attendance.status,
          toStatus: result.status,
          fromCheckInAt: attendance.checkInAt,
          toCheckInAt: attendance.checkInAt,
          fromCheckOutAt: attendance.checkOutAt,
          toCheckOutAt: attendance.checkOutAt,
          reason: decision === 'APPROVED' ? '임시 출석 승인' : '임시 출석 반려',
        },
      });
    });
    return attendance.member.id;
  }
}

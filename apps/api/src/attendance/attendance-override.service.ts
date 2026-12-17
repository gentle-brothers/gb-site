import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ApiErrorCode,
  AttendanceStatus,
  isEventTarget,
  memberWindow,
  recordsAttendance,
  type AttendanceOverrideInput,
  type AttendanceRecordDto,
} from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { calculateApprovedRequest, scoreOf } from './calculate-attendance.js';

const iso = (value: Date | null) => value?.toISOString() ?? null;

/** 운영진의 출석 수정. 모든 변경은 attendance_log에 남고, 본인 기록은 고치지 못한다. */
@Injectable()
export class AttendanceOverrideService {
  constructor(private readonly prisma: PrismaService) {}

  async get(eventId: string, memberId: string): Promise<AttendanceRecordDto> {
    const { event, window, current } = await this.load(eventId, memberId);
    const logs = current
      ? await this.prisma.attendanceLog.findMany({
          where: { attendanceId: current.id },
          include: { changedBy: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
        })
      : [];
    const request = current?.request && !current.request.decision ? current.request : null;
    return {
      window,
      rules: {
        lateAfterMin: event.policy.lateAfterMin,
        earlyLeaveBeforeMin: event.policy.earlyLeaveBeforeMin,
      },
      record: current
        ? { status: current.status, checkInAt: iso(current.checkInAt), checkOutAt: iso(current.checkOutAt) }
        : null,
      request: request && {
        id: request.id,
        reason: request.reason,
        memo: request.memo,
        requestedAt: request.createdAt.toISOString(),
        status: calculateApprovedRequest(window, event.policy, current!.checkInAt!, current!.checkOutAt).status,
      },
      logs: logs.map((log) => ({
        fromStatus: log.fromStatus,
        toStatus: log.toStatus,
        fromCheckInAt: iso(log.fromCheckInAt),
        toCheckInAt: iso(log.toCheckInAt),
        fromCheckOutAt: iso(log.fromCheckOutAt),
        toCheckOutAt: iso(log.toCheckOutAt),
        reason: log.reason,
        changedByName: log.changedBy.name,
        createdAt: log.createdAt.toISOString(),
      })),
    };
  }

  async save(user: AuthUser, eventId: string, memberId: string, input: AttendanceOverrideInput): Promise<void> {
    if (user.id === memberId) {
      throw new ForbiddenException({ code: ApiErrorCode.ROLE_REQUIRED, message: '내 출석은 다른 운영진이 고쳐야 해요' });
    }
    const { event, current } = await this.load(eventId, memberId);
    const absent = input.status === AttendanceStatus.ABSENT;
    const data = {
      status: input.status,
      score: scoreOf(input.status, event.policy),
      checkInAt: absent || !input.checkInAt ? null : new Date(input.checkInAt),
      checkOutAt: absent || !input.checkOutAt ? null : new Date(input.checkOutAt),
    };
    await this.prisma.$transaction(async (tx) => {
      const attendanceId = current
        ? (await tx.attendance.update({ where: { id: current.id }, data })).id
        : (await tx.attendance.create({ data: { eventId, memberId, ...data } })).id;
      // 대기 중인 임시 출석을 직접 고치면 그 신청도 처리한 것으로 남긴다.
      await tx.attendanceRequest.updateMany({
        where: { attendanceId, decision: null },
        data: { decision: absent ? 'REJECTED' : 'APPROVED', decidedById: user.id, decidedAt: new Date() },
      });
      await tx.attendanceLog.create({
        data: {
          attendanceId,
          changedById: user.id,
          fromStatus: current?.status ?? null,
          toStatus: data.status,
          fromCheckInAt: current?.checkInAt ?? null,
          toCheckInAt: data.checkInAt,
          fromCheckOutAt: current?.checkOutAt ?? null,
          toCheckOutAt: data.checkOutAt,
          reason: input.reason,
        },
      });
    });
  }

  /** 출석을 받는 일정의 대상 단원이거나, 이미 기록이 있는 단원만 */
  private async load(eventId: string, memberId: string) {
    const [event, member, current] = await Promise.all([
      this.prisma.event.findUnique({
        where: { id: eventId },
        include: {
          policy: true,
          targetParts: { select: { partId: true } },
          segmentParts: { select: { partId: true, segment: true } },
        },
      }),
      this.prisma.member.findUnique({
        where: { id: memberId },
        select: { id: true, partId: true, memberType: true, status: true },
      }),
      this.prisma.attendance.findUnique({
        where: { eventId_memberId: { eventId, memberId } },
        include: { request: true },
      }),
    ]);
    if (!event || !member) throw new NotFoundException('출석을 찾을 수 없어요');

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
    const window = memberWindow(time, member.partId);
    const target = { ...event, partIds: event.targetParts.map((t) => t.partId) };
    if (!recordsAttendance(event) || (!current && (!window || !isEventTarget(target, member)))) {
      throw new ForbiddenException({ code: ApiErrorCode.EVENT_NOT_TARGET, message: '이 일정의 대상이 아니에요' });
    }
    return { event, window: window ?? { startsAt: time.startsAt, endsAt: time.endsAt }, current };
  }
}

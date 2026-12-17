import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ATTENDANCE_REQUEST_REASON_LABEL } from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import type { NotificationJob } from '../generated/prisma/client.js';
import { NotificationQueue, type NotificationPlan } from '../notifications/notification-queue.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { countPartLeaders, partLeaderWhere } from './part-leaders.js';

/** 임시 출석 신청 알림. 신청자 파트의 파트장에게만 간다. */
@Injectable()
export class AttendanceRequestNoticeService implements OnModuleInit {
  private readonly logger = new Logger(AttendanceRequestNoticeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: NotificationQueue,
  ) {}

  onModuleInit() {
    this.queue.register('ATTENDANCE_REQUESTED', (job) => this.plan(job));
  }

  /** 알림 예약에 실패해도 신청은 성공으로 둔다. */
  async requested(user: AuthUser, requestId: string): Promise<{ hasLeader: boolean }> {
    const hasLeader = (await countPartLeaders(this.prisma, user)) > 0;
    if (hasLeader) {
      try {
        await this.queue.schedule({
          type: 'ATTENDANCE_REQUESTED',
          runAt: new Date(),
          dedupeKey: `ATTENDANCE_REQUESTED:${requestId}`,
          payload: { requestId },
        });
      } catch (error) {
        this.logger.error(`임시 출석 알림 예약 실패 (${error instanceof Error ? error.name : 'Error'})`);
      }
    }
    return { hasLeader };
  }

  private async plan(job: NotificationJob): Promise<NotificationPlan> {
    const { requestId } = job.payload as { requestId: string };
    const request = await this.prisma.attendanceRequest.findUnique({
      where: { id: requestId },
      select: {
        reason: true,
        decision: true,
        attendance: {
          select: {
            event: { select: { id: true, title: true } },
            member: { select: { id: true, name: true, partId: true, part: { select: { name: true } } } },
          },
        },
      },
    });
    // 이미 처리했으면 알릴 필요가 없다.
    if (!request || request.decision) return null;
    const { member, event } = request.attendance;
    if (!member.partId) return null;
    const leaders = await this.prisma.member.findMany({
      where: partLeaderWhere({ id: member.id, partId: member.partId }),
      select: { id: true },
    });
    return {
      memberIds: leaders.map((l) => l.id),
      message: {
        title: '임시 출석 신청이 왔어요',
        body: `${member.part?.name} ${member.name} · ${event.title} · ${ATTENDANCE_REQUEST_REASON_LABEL[request.reason]}`,
        url: `/schedule/${event.id}`,
      },
    };
  }
}

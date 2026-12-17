import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { MemberApprovalAction } from '@gentle-brothers/shared';
import type { NotificationJob } from '../generated/prisma/client.js';
import { NotificationQueue, type NotificationPlan } from '../notifications/notification-queue.js';
import { PrismaService } from '../prisma/prisma.service.js';

const MESSAGES = {
  [MemberApprovalAction.APPROVE]: { title: '가입이 승인됐어요', body: '이제 앱을 쓸 수 있어요.' },
  [MemberApprovalAction.MERGE]: { title: '가입이 승인됐어요', body: '기존 단원 정보에 연결했어요. 다시 로그인해 주세요.' },
  [MemberApprovalAction.REJECT]: { title: '가입 신청이 반려됐어요', body: '사유를 확인하고 다시 신청할 수 있어요.' },
  [MemberApprovalAction.UNDO]: { title: '가입 처리가 취소됐어요', body: '다시 승인 대기 상태예요.' },
};

/** 가입 처리 알림. 신청자 본인에게만 가고, 병합했으면 연결된 기존 단원에게 간다. */
@Injectable()
export class SignupNoticeService implements OnModuleInit {
  private readonly logger = new Logger(SignupNoticeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: NotificationQueue,
  ) {}

  onModuleInit() {
    this.queue.register('SIGNUP_DECIDED', (job) => this.plan(job));
  }

  /** 알림 예약에 실패해도 처리는 성공으로 둔다. */
  async decided(logId: string): Promise<void> {
    try {
      await this.queue.schedule({
        type: 'SIGNUP_DECIDED',
        runAt: new Date(),
        dedupeKey: `SIGNUP_DECIDED:${logId}`,
        payload: { logId },
      });
    } catch (error) {
      this.logger.error(`가입 알림 예약 실패 (${error instanceof Error ? error.name : 'Error'})`);
    }
  }

  private async plan(job: NotificationJob): Promise<NotificationPlan> {
    const { logId } = job.payload as { logId: string };
    const log = await this.prisma.memberApprovalLog.findUnique({ where: { id: logId } });
    if (!log) return null;
    // 보내기 전에 다시 처리됐으면(승인 직후 되돌림 등) 마지막 처리의 알림만 간다.
    const latest = await this.prisma.memberApprovalLog.findFirst({
      where: { memberId: log.memberId },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    if (latest?.id !== log.id) return null;
    const merged = log.action === MemberApprovalAction.MERGE;
    return {
      memberIds: [merged ? log.mergedIntoId! : log.memberId],
      message: { ...MESSAGES[log.action], url: '/' },
    };
  }
}

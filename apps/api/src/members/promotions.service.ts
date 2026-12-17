import { ConflictException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  ApiErrorCode,
  MemberStatus,
  MemberType,
  Role,
  type PromotionItem,
  type PromotionListDto,
} from '@gentle-brothers/shared';
import type { NotificationJob } from '../generated/prisma/client.js';
import { NotificationQueue, type NotificationPlan } from '../notifications/notification-queue.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MemberActivityService } from './member-activity.service.js';
import { recordMemberState } from './member-state-log.js';

const alreadyHandled = () =>
  new ConflictException({ code: ApiErrorCode.MEMBER_STATE_INVALID, message: '이미 처리했거나 제안 대상이 아니에요' });

/** 정단원 전환 제안과 승인 (ST-08). 자동으로 바꾸지 않고, 제안은 단원마다 한 번만 한다. */
@Injectable()
export class PromotionsService implements OnModuleInit {
  private readonly logger = new Logger(PromotionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: NotificationQueue,
    private readonly activity: MemberActivityService,
  ) {}

  onModuleInit() {
    this.queue.register('PROMOTION_SUGGESTED', (job) => this.plan(job));
  }

  /** 출석이 확정될 때마다 부른다. 실패해도 출석 처리는 성공으로 둔다. */
  async check(memberId: string): Promise<void> {
    try {
      const waiting = {
        id: memberId,
        memberType: MemberType.NEW,
        status: MemberStatus.ACTIVE,
        promotionSuggestedAt: null,
      };
      if (!(await this.prisma.member.findFirst({ where: waiting, select: { id: true } }))) return;
      if ((await this.activity.countPromotionAttendance(memberId)) < (await this.required())) return;
      // 동시에 확정돼도 한 번만 제안한다.
      const { count } = await this.prisma.member.updateMany({ where: waiting, data: { promotionSuggestedAt: new Date() } });
      if (count === 0) return;
      await this.queue.schedule({
        type: 'PROMOTION_SUGGESTED',
        runAt: new Date(),
        dedupeKey: `PROMOTION_SUGGESTED:${memberId}`,
        payload: { memberId },
      });
    } catch (error) {
      this.logger.error(`정단원 전환 제안 실패 (${error instanceof Error ? error.name : 'Error'})`);
    }
  }

  /** 제안한 신입 중 지금도 조건을 채우는 단원. 출석이 고쳐져 모자라면 빠진다. */
  async list(): Promise<PromotionListDto> {
    const [required, members] = await Promise.all([
      this.required(),
      this.prisma.member.findMany({
        where: {
          memberType: MemberType.NEW,
          status: MemberStatus.ACTIVE,
          mergedIntoId: null,
          promotionSuggestedAt: { not: null },
        },
        select: { id: true, name: true, promotionDeferredAt: true, part: { select: { name: true } } },
        orderBy: { promotionSuggestedAt: 'asc' },
      }),
    ]);
    const items: PromotionItem[] = await Promise.all(
      members.map(async (m) => ({
        id: m.id,
        name: m.name,
        partName: m.part?.name ?? null,
        dates: await this.activity.promotionDates(m.id),
        deferredAt: m.promotionDeferredAt?.toISOString() ?? null,
      })),
    );
    const met = items.filter((i) => i.dates.length >= required);
    return { required, suggested: met.filter((i) => !i.deferredAt), deferred: met.filter((i) => i.deferredAt) };
  }

  async approve(memberId: string, actorId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const where = { id: memberId, memberType: MemberType.NEW, promotionSuggestedAt: { not: null } };
      const current = await tx.member.findFirst({ where, select: { status: true, memberType: true } });
      if (!current) throw alreadyHandled();
      const { count } = await tx.member.updateMany({ where, data: { memberType: MemberType.REGULAR } });
      if (count === 0) throw alreadyHandled();
      await recordMemberState(tx, memberId, current, { memberType: MemberType.REGULAR }, actorId);
    });
  }

  async defer(memberId: string): Promise<void> {
    const { count } = await this.prisma.member.updateMany({
      where: {
        id: memberId,
        memberType: MemberType.NEW,
        promotionSuggestedAt: { not: null },
        promotionDeferredAt: null,
      },
      data: { promotionDeferredAt: new Date() },
    });
    if (count === 0) throw alreadyHandled();
  }

  private async required(): Promise<number> {
    const policy = await this.prisma.attendancePolicy.findFirst({
      where: { effectiveFrom: { lte: new Date() } },
      orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }],
      select: { promotionAttendCount: true },
    });
    return policy?.promotionAttendCount ?? 3;
  }

  private async plan(job: NotificationJob): Promise<NotificationPlan> {
    const { memberId } = job.payload as { memberId: string };
    const member = await this.prisma.member.findUnique({
      where: { id: memberId },
      select: { name: true, memberType: true, promotionDeferredAt: true },
    });
    // 이미 처리했으면 알릴 필요가 없다.
    if (!member || member.memberType !== MemberType.NEW || member.promotionDeferredAt) return null;
    const staff = await this.prisma.member.findMany({
      where: { role: { in: [Role.STAFF, Role.ADMIN] }, status: MemberStatus.ACTIVE },
      select: { id: true },
    });
    return {
      memberIds: staff.map((s) => s.id),
      message: {
        title: '정단원 전환 제안',
        body: `${member.name} 단원이 정단원 조건(연습 ${await this.required()}회 출석)을 충족했어요. 정단원으로 변경할까요?`,
        url: '/staff/promotions',
      },
    };
  }
}

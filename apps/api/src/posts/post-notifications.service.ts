import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PostKind } from '@gentle-brothers/shared';
import { MemberStatus } from '@gentle-brothers/shared';
import type { NotificationJob } from '../generated/prisma/client.js';
import { NotificationQueue, type NotificationPlan } from '../notifications/notification-queue.js';
import { NotificationRunner } from '../notifications/notification-runner.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { preparePostBody } from './post-body.js';

const BODY_LENGTH = 60;

/**
 * 공지와 소식 알림(#104). 글을 올리는 요청 안에서 바로 보낸다(Cloud Run은 응답 뒤 CPU를 줄인다).
 * 받는 사람은 보내는 시점의 대상 단원 중 글쓴이를 뺀 활동 중인 단원이고, 종류별로 끈 사람은 뺀다.
 */
@Injectable()
export class PostNotificationsService implements OnModuleInit {
  private readonly logger = new Logger(PostNotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: NotificationQueue,
    private readonly runner: NotificationRunner,
  ) {}

  onModuleInit() {
    this.queue.register('POST_CREATED', (job) => this.createdPlan(job));
  }

  /** 알림 실패가 글 저장을 막지 않는다. */
  async created(postId: string) {
    try {
      const now = new Date();
      await this.queue.scheduleNew([
        { type: 'POST_CREATED', runAt: now, dedupeKey: `POST_CREATED:${postId}`, payload: { postId } },
      ]);
      const summary = await this.runner.runDue(now);
      this.logger.log(`글 알림 즉시 처리 (완료 ${summary.done}, 취소 ${summary.canceled}, 실패 ${summary.failed})`);
    } catch (error) {
      this.logger.error(`글 알림 예약 실패 (${error instanceof Error ? error.name : 'Error'})`);
    }
  }

  private async createdPlan(job: NotificationJob): Promise<NotificationPlan> {
    const { postId } = job.payload as { postId: string };
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      include: { targetParts: { select: { partId: true } }, author: { select: { name: true } } },
    });
    if (!post) return null;
    const notice = post.kind === PostKind.NOTICE;
    const members = await this.prisma.member.findMany({
      where: {
        status: MemberStatus.ACTIVE,
        mergedIntoId: null,
        id: { not: post.authorId },
        ...(post.targetScope === 'PARTS' ? { partId: { in: post.targetParts.map((t) => t.partId) } } : {}),
        // 설정을 저장한 적이 없는 단원(행 없음)은 받는다.
        NOT: { notificationPreference: { is: notice ? { notice: false } : { news: false } } },
      },
      select: { id: true },
    });
    const preview = preparePostBody(post.body).text.slice(0, BODY_LENGTH);
    return {
      memberIds: members.map((m) => m.id),
      message: notice
        ? { title: '새 공지가 올라왔어요', body: post.title ?? preview, url: `/board/posts/${post.id}` }
        : {
            title: `${post.author.name}님의 새 소식`,
            body: post.title ? post.title : preview,
            url: `/board/posts/${post.id}`,
          },
    };
  }
}

import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NotificationPreferenceDto, PushMessage, PushSubscriptionInput } from '@gentle-brothers/shared';
import webpush from 'web-push';
import { PrismaService } from '../prisma/prisma.service.js';

interface Subscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** 웹 푸시 구독과 발송. endpoint와 키는 로그에 남기지 않는다. */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /** VAPID 키가 다 있어야 발송할 수 있다. 없어도 앱은 뜬다. */
  private vapid() {
    const publicKey = this.config.get<string>('VAPID_PUBLIC_KEY');
    const privateKey = this.config.get<string>('VAPID_PRIVATE_KEY');
    const subject = this.config.get<string>('VAPID_SUBJECT');
    return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
  }

  isConfigured() {
    return this.vapid() !== null;
  }

  publicKey() {
    return { publicKey: this.vapid()?.publicKey ?? null };
  }

  /** 공지와 소식 알림 수신 설정. 저장한 적이 없으면 둘 다 받는다. */
  async preference(memberId: string): Promise<NotificationPreferenceDto> {
    const row = await this.prisma.notificationPreference.findUnique({ where: { memberId } });
    return { notice: row?.notice ?? true, news: row?.news ?? true };
  }

  async setPreference(memberId: string, value: NotificationPreferenceDto): Promise<NotificationPreferenceDto> {
    await this.prisma.notificationPreference.upsert({
      where: { memberId },
      create: { memberId, ...value },
      update: value,
    });
    return value;
  }

  /** 같은 기기(endpoint)를 다른 단원이 쓰면 지금 로그인한 단원의 것이 된다. */
  async subscribe(memberId: string, { endpoint, keys }: PushSubscriptionInput, userAgent?: string): Promise<void> {
    const data = { memberId, p256dh: keys.p256dh, auth: keys.auth, userAgent: userAgent?.slice(0, 300) ?? null };
    await this.prisma.pushSubscription.upsert({ where: { endpoint }, create: { endpoint, ...data }, update: data });
  }

  async unsubscribe(memberId: string, endpoint: string): Promise<void> {
    await this.prisma.pushSubscription.deleteMany({ where: { endpoint, memberId } });
  }

  async sendTest(memberId: string, endpoint: string): Promise<void> {
    const subscription = await this.prisma.pushSubscription.findFirst({ where: { endpoint, memberId } });
    if (!subscription) throw new NotFoundException('알림을 다시 켜 주세요');
    const sent = await this.send(subscription, {
      title: '젠틀브라더스',
      body: '알림이 잘 도착했어요.',
      url: '/me',
    });
    if (sent !== 'sent') throw new ServiceUnavailableException('알림을 보내지 못했어요. 알림을 껐다가 다시 켜 주세요');
  }

  /** 한 기기에 보낸다. 만료된 구독(404, 410)은 지우고 'gone', 잠깐의 실패는 'failed' */
  async send(subscription: Subscription, message: PushMessage): Promise<'sent' | 'gone' | 'failed'> {
    const vapid = this.vapid();
    if (!vapid) throw new ServiceUnavailableException('아직 알림을 보낼 수 없어요');
    const { endpoint, p256dh, auth } = subscription;
    try {
      await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(message), {
        vapidDetails: vapid,
        TTL: 3600,
        timeout: 10_000,
      });
      return 'sent';
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      this.logger.warn(`푸시 발송 실패 (status ${status ?? '없음'})`);
      if (status !== 404 && status !== 410) return 'failed';
      await this.prisma.pushSubscription.deleteMany({ where: { endpoint } });
      return 'gone';
    }
  }
}

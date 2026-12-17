import { pushSubscriptionSchema } from '@gentle-brothers/shared';
import webpush from 'web-push';
import { PushService } from './push.service.js';

const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc';
const stored = { endpoint: ENDPOINT, p256dh: 'p', auth: 'a' };

describe('웹 푸시', () => {
  const prisma = { pushSubscription: { findFirst: vi.fn(), upsert: vi.fn(), deleteMany: vi.fn() } };
  let env: Record<string, string>;
  const service = new PushService(prisma as never, { get: (key: string) => env[key] } as never);
  const sendNotification = vi.spyOn(webpush, 'sendNotification');

  beforeEach(() => {
    vi.resetAllMocks();
    env = { VAPID_PUBLIC_KEY: 'pub', VAPID_PRIVATE_KEY: 'priv', VAPID_SUBJECT: 'mailto:a@example.com' };
  });

  it('푸시 서비스의 https 주소만 받는다', () => {
    const ok = (endpoint: string) =>
      pushSubscriptionSchema.safeParse({ endpoint, keys: { p256dh: 'p', auth: 'a' } }).success;
    expect(ok(ENDPOINT)).toBe(true);
    expect(ok('https://web.push.apple.com/xyz')).toBe(true);
    expect(ok('http://fcm.googleapis.com/x')).toBe(false);
    expect(ok('https://localhost/x')).toBe(false);
    expect(ok('https://fcm.googleapis.com.evil.test/x')).toBe(false);
  });

  it('VAPID 키가 없으면 공개 키를 주지 않고 보내지 않는다', async () => {
    env = {};
    expect(service.publicKey()).toEqual({ publicKey: null });
    await expect(service.send(stored, { title: 't', body: 'b', url: '/' })).rejects.toMatchObject({ status: 503 });
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it('내 구독이 아니면 테스트 알림을 보내지 않는다', async () => {
    prisma.pushSubscription.findFirst.mockResolvedValue(null);
    await expect(service.sendTest('me', ENDPOINT)).rejects.toMatchObject({ status: 404 });
    expect(prisma.pushSubscription.findFirst).toHaveBeenCalledWith({ where: { endpoint: ENDPOINT, memberId: 'me' } });
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it('만료된 구독(410)은 지운다', async () => {
    sendNotification.mockRejectedValue({ statusCode: 410 });
    await expect(service.send(stored, { title: 't', body: 'b', url: '/' })).resolves.toBe('gone');
    expect(prisma.pushSubscription.deleteMany).toHaveBeenCalledWith({ where: { endpoint: ENDPOINT } });
  });
});

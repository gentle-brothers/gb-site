import { z } from 'zod';

/** 브라우저들의 푸시 서비스. 서버가 이 주소로 요청을 보내므로 아무 주소나 받지 않는다. */
const PUSH_HOSTS = ['fcm.googleapis.com', 'push.apple.com', 'push.services.mozilla.com', 'notify.windows.com'];

export const isPushEndpoint = (value: string) => {
  try {
    const { protocol, hostname } = new URL(value);
    return protocol === 'https:' && PUSH_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`));
  } catch {
    return false;
  }
};

const endpoint = z.string().max(2000).refine(isPushEndpoint, { error: '알림을 받을 수 없는 주소예요' });

/** 이 기기의 구독. PushSubscription.toJSON()의 모양이다. */
export const pushSubscriptionSchema = z.object({
  endpoint,
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;

export const pushEndpointSchema = z.object({ endpoint });
export type PushEndpointInput = z.infer<typeof pushEndpointSchema>;

export interface PushPublicKeyDto {
  /** 서버에 VAPID 키가 없으면 null */
  publicKey: string | null;
}

/** 푸시에 담아 보내는 내용. 개인정보를 넣지 않는다. */
export interface PushMessage {
  title: string;
  body: string;
  /** 알림을 눌렀을 때 열 화면. 앱 안의 경로 */
  url: string;
  /** 알림을 바로 채팅방으로 열 때의 주소. 카카오톡 오픈채팅방, 팀채팅 주소만 허용한다. */
  chatUrl?: string;
  /** 같은 tag의 알림은 기기에서 하나로 겹친다. */
  tag?: string;
}

/** 알림 종류별 수신 설정(ME-02). 일정과 출석 알림은 끌 수 없고 공지와 소식만 고른다. */
export const notificationPreferenceSchema = z.object({
  notice: z.boolean(),
  news: z.boolean(),
});
export type NotificationPreferenceDto = z.infer<typeof notificationPreferenceSchema>;

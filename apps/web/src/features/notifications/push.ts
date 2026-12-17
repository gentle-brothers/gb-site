import type { PushSubscriptionInput } from '@gentle-brothers/shared'
import { deleteSubscription, getPushPublicKey, postTestPush, putSubscription } from './api'

/**
 * 이 기기의 알림 상태.
 * ios-install: 아이폰은 홈 화면에 추가해야 알림을 받는다. unconfigured: 서버에 VAPID 키가 없다.
 */
export type PushState = 'on' | 'off' | 'denied' | 'ios-install' | 'unsupported' | 'unconfigured'

function environment(): 'ok' | 'ios-install' | 'unsupported' {
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    // iPadOS는 Mac으로 알려 온다.
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const installed =
    matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  if (ios && !installed) return 'ios-install'
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? 'ok' : 'unsupported'
}

const current = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null

const toInput = (subscription: PushSubscription) => subscription.toJSON() as PushSubscriptionInput

/** VAPID 공개 키(base64url)를 구독에 넣는 바이트로 */
function toBytes(key: string) {
  const base64 = key.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(key.length / 4) * 4, '=')
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

export async function readPush(): Promise<{ state: PushState; publicKey: string | null }> {
  const env = environment()
  if (env !== 'ok') return { state: env, publicKey: null }
  const { publicKey } = await getPushPublicKey()
  if (!publicKey) return { state: 'unconfigured', publicKey }
  if (Notification.permission === 'denied') return { state: 'denied', publicKey }
  const subscription = Notification.permission === 'granted' ? await current() : null
  if (!subscription) return { state: 'off', publicKey }
  // 서버에서 지워졌거나 다른 단원이 쓰던 기기일 수 있어 다시 알린다.
  await putSubscription(toInput(subscription))
  return { state: 'on', publicKey }
}

/** 버튼을 눌렀을 때만 부른다. 권한 요청이 첫 번째여야 아이폰이 받아 준다. */
export async function enablePush(publicKey: string) {
  if ((await Notification.requestPermission()) !== 'granted') return
  const registration = await navigator.serviceWorker.ready
  // 서버 키가 바뀌었으면 옛 구독이 남아 있어 새로 구독할 수 없다.
  await (await registration.pushManager.getSubscription())?.unsubscribe()
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: toBytes(publicKey),
  })
  await putSubscription(toInput(subscription))
}

/** 이 기기의 알림을 끈다. 로그아웃할 때도 불러, 다음에 쓰는 사람에게 내 알림이 가지 않게 한다. */
export async function disablePush() {
  if (!('serviceWorker' in navigator)) return
  const subscription = await current()
  if (!subscription) return
  await subscription.unsubscribe()
  await deleteSubscription(subscription.endpoint)
}

export async function sendTestPush() {
  const subscription = await current()
  if (subscription) await postTestPush(subscription.endpoint)
}

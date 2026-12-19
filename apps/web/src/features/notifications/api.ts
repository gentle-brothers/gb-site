import type { NotificationPreferenceDto, PushPublicKeyDto, PushSubscriptionInput } from '@gentle-brothers/shared'
import { api } from '@/lib/api'

const json = (method: string, body: unknown) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const getPushPublicKey = () => api<PushPublicKeyDto>('/push/public-key')
export const putSubscription = (input: PushSubscriptionInput) => api<void>('/push/subscription', json('PUT', input))
export const deleteSubscription = (endpoint: string) => api<void>('/push/subscription', json('DELETE', { endpoint }))
export const postTestPush = (endpoint: string) => api<void>('/push/test', json('POST', { endpoint }))
export const getPreference = () => api<NotificationPreferenceDto>('/push/preferences')
export const putPreference = (value: NotificationPreferenceDto) =>
  api<NotificationPreferenceDto>('/push/preferences', json('PUT', value))

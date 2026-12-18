import type { ContactRequest, OnboardingInfo, OnboardingRequest } from '@gentle-brothers/shared'
import { api } from '@/lib/api'

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const redeemInvite = (code: string) => api<void>('/auth/invite', json('POST', { code }))
export const getOnboarding = () => api<OnboardingInfo>('/auth/profile')
export const completeOnboarding = (body: OnboardingRequest) => api<void>('/auth/profile', json('PUT', body))
export const updateContact = (body: ContactRequest) => api<void>('/auth/profile', json('PATCH', body))

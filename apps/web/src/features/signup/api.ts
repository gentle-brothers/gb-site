import type { MySignup, SignupRequest } from '@gentle-brothers/shared'
import { api } from '@/lib/api'

export const getMySignup = () => api<MySignup>('/signup')

/** 신청, 승인 전 수정, 반려 뒤 재신청이 모두 같은 요청이다. */
export const submitSignup = (body: SignupRequest) =>
  api<MySignup>('/signup', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

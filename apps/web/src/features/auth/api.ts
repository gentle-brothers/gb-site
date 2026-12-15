import type { MemberStatus, Role } from '@gentle-brothers/shared'
import { api } from '@/lib/api'

export interface Me {
  id: string
  name: string
  role: Role
  status: MemberStatus
  partId: string | null
  isPartLeader: boolean
}

export const KAKAO_LOGIN_URL = '/api/v1/auth/kakao'

export const getMe = () => api<Me>('/auth/me')
export const logout = () => api<void>('/auth/logout', { method: 'POST' })

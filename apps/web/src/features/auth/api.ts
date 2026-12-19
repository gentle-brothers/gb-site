import type {
  AuthProvider,
  MemberStatus,
  MemberType,
  Position,
  Role,
} from '@gentle-brothers/shared'
import { POSITION_LABEL } from '@gentle-brothers/shared'
import { api } from '@/lib/api'

export interface Me {
  id: string
  name: string
  role: Role
  status: MemberStatus
  memberType: MemberType
  partId: string | null
  partName: string | null
  partAbbreviation: string | null
  avatarUrl: string | null
  position: Position
  isPartLeader: boolean
  /** 초대 코드로 연결한 뒤 남은 정보와 동의를 아직 적지 않았다. */
  needsInfo: boolean
}

export interface LinkedAccount {
  provider: AuthProvider
  linkedAt: string
}

/** 서버는 /api/v1/auth/<provider> 로 이동하면 해당 로그인 화면으로 보낸다. */
export const providerPath = (provider: AuthProvider) =>
  provider.toLowerCase() as Lowercase<AuthProvider>

export const loginUrl = (provider: AuthProvider) =>
  `/api/v1/auth/${providerPath(provider)}`

export const getMe = () => api<Me>('/auth/me')
export const getAccounts = () =>
  api<{ items: LinkedAccount[] }>('/auth/accounts').then((r) => r.items)
export const unlinkAccount = (provider: AuthProvider) =>
  api<void>(`/auth/accounts/${providerPath(provider)}`, { method: 'DELETE' })

/**
 * 계정 연결은 페이지 이동으로 시작한다. 액세스 토큰이 만료됐을 수 있어서,
 * 먼저 api()로 한 번 호출해 필요하면 리프레시한 뒤 이동한다.
 */
export async function startLink(provider: AuthProvider) {
  await getMe()
  window.location.href = `${loginUrl(provider)}/link`
}
export const logout = () => api<void>('/auth/logout', { method: 'POST' })

/** 내 이름 · 악기 약어 · 직책. 약어가 없으면 파트 이름을 쓰고, 일반 단원은 직책을 생략한다. */
export function meLabel(me: Me | undefined): string {
  if (!me) return ''
  return [me.name, me.partAbbreviation ?? me.partName, me.position === 'TUTTI' ? null : POSITION_LABEL[me.position]]
    .filter(Boolean)
    .join(' · ')
}

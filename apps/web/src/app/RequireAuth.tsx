import { Navigate, Outlet, useLocation } from 'react-router'
import { MemberStatus } from '@gentle-brothers/shared'
import { useMe } from '@/features/auth/hooks'
import { useMySignup } from '@/features/signup/hooks'

/** 승인 전 신청자가 들어갈 수 있는 화면. 나머지는 모두 막는다. */
const PENDING_ALLOWED = ['/signup', '/signup/status', '/me']

/**
 * 로그인한 사람만 통과시킨다.
 * 승인 대기(PENDING)는 신청 화면, 대기 화면, 내 정보 외에는 갈 수 없고, 상태에 맞는 화면으로 보낸다.
 * (처리방침 /privacy는 로그인 없이 보는 화면이라 이 가드 밖에 있다.)
 */
export function RequireAuth() {
  const { data: me, isPending } = useMe()
  const { pathname } = useLocation()
  const signup = useMySignup(me?.status)

  if (isPending) {
    return (
      <p className="p-6 text-sm text-muted-foreground">불러오는 중이에요</p>
    )
  }
  if (!me) return <Navigate to="/login" replace />
  if (me.needsInfo && pathname !== '/invite/info') return <Navigate to="/invite/info" replace />

  if (me.status === MemberStatus.PENDING && !PENDING_ALLOWED.includes(pathname)) {
    if (signup.isPending) {
      return (
        <p className="p-6 text-sm text-muted-foreground">불러오는 중이에요</p>
      )
    }
    const applied = signup.data && signup.data.state !== 'NOT_APPLIED'
    return <Navigate to={applied ? '/signup/status' : '/signup'} replace />
  }
  return <Outlet />
}

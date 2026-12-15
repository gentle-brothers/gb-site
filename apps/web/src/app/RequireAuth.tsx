import { Navigate, Outlet, useLocation } from 'react-router'
import { MemberStatus } from '@gentle-brothers/shared'
import { useMe } from '@/features/auth/hooks'

/** 로그인한 사람만 통과시킨다. 가입 대기 중이면 가입 신청 화면으로 보낸다. */
export function RequireAuth() {
  const { data: me, isPending } = useMe()
  const { pathname } = useLocation()

  if (isPending) {
    return (
      <p className="p-6 text-sm text-muted-foreground">불러오는 중이에요</p>
    )
  }
  if (!me) return <Navigate to="/login" replace />
  if (me.status === MemberStatus.PENDING && pathname !== '/signup') {
    return <Navigate to="/signup" replace />
  }
  return <Outlet />
}

import { Navigate, Outlet, useLocation } from 'react-router'
import { useMe } from '@/features/auth/hooks'

/**
 * 로그인한 사람만 통과시킨다. 남은 정보를 적기 전에는 그 화면으로 보낸다.
 * (처리방침 /privacy는 로그인 없이 보는 화면이라 이 가드 밖에 있다.)
 */
export function RequireAuth() {
  const { data: me, isPending } = useMe()
  const { pathname } = useLocation()

  if (isPending) {
    return (
      <p className="p-6 text-sm text-muted-foreground">불러오는 중이에요</p>
    )
  }
  if (!me) return <Navigate to="/login" replace />
  if (me.needsInfo && pathname !== '/invite/info') return <Navigate to="/invite/info" replace />
  return <Outlet />
}

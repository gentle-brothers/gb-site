import { Navigate, Outlet } from 'react-router'
import { useMe } from '@/features/auth/hooks'
import { isStaffRole } from './navItems'

/** 운영진 이상만 통과시킨다. 화면 가드일 뿐이고 API도 따로 권한을 검사한다. */
export function RequireStaff() {
  const { data: me } = useMe()
  if (!isStaffRole(me?.role)) return <Navigate to="/" replace />
  return <Outlet />
}

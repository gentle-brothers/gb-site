import { useEffect } from 'react'
import { Navigate, Outlet } from 'react-router'
import { toast } from '@/components/ui/toast'
import { useMe } from '@/features/auth/hooks'
import { isNewMember } from './navItems'

function Blocked() {
  useEffect(() => {
    toast.add({ id: 'regular-only', title: '정단원이 되면 이용할 수 있어요' })
  }, [])
  return <Navigate to="/" replace />
}

/** 신입에게 닫힌 화면. 안내하고 홈으로 보낸다. 화면 가드일 뿐이고 API도 따로 막는다. */
export function RequireRegular() {
  const { data: me } = useMe()
  return isNewMember(me) ? <Blocked /> : <Outlet />
}

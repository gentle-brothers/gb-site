import { Outlet } from 'react-router'
import { MemberStatus } from '@gentle-brothers/shared'
import { useMe } from '@/features/auth/hooks'
import { cn } from '@/lib/utils'
import { BottomTabs } from './BottomTabs'
import { isNewMember, isStaffRole, navItemsFor } from './navItems'
import { StaffSidebar } from './StaffSidebar'

/**
 * 로그인한 단원의 공통 레이아웃.
 * - 단원: 모바일 화면 그대로, PC에서는 가운데 480px 폭
 * - 운영진: 모바일은 하단 탭, PC(md 이상)는 왼쪽 메뉴(접을 수 있음) + 넓은 본문
 */
export function AppShell() {
  const { data: me } = useMe()
  const items = navItemsFor(me?.role, isNewMember(me))
  const pending = me?.status === MemberStatus.PENDING
  const staff = !pending && isStaffRole(me?.role)

  return (
    <div className={cn('min-h-dvh', staff && 'md:flex')}>
      {staff && <StaffSidebar items={items} />}

      <div
        className={cn(
          'flex min-h-dvh min-w-0 flex-1 flex-col',
          !staff && 'mx-auto max-w-120 md:border-x md:border-border',
        )}
      >
        <main className={cn('w-full flex-1', staff && 'bg-canvas md:px-4')}>
          <Outlet />
        </main>
        {!pending && (
          <BottomTabs items={items} className={cn(staff && 'md:hidden')} />
        )}
      </div>
    </div>
  )
}

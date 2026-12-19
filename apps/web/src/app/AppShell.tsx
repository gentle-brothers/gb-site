import { Outlet } from 'react-router'
import { useMe } from '@/features/auth/hooks'
import { BottomTabs } from './BottomTabs'
import { navItemsFor } from './navItems'
import { StaffSidebar } from './StaffSidebar'

/**
 * 로그인한 단원의 공통 레이아웃.
 * 모바일은 하단 탭, PC(md 이상)는 왼쪽 메뉴(접을 수 있음) + 넓은 본문이다. 단원과 운영진이 같다.
 */
export function AppShell() {
  const { data: me } = useMe()
  const items = navItemsFor(me?.role)

  return (
    <div className="min-h-dvh md:flex">
      <StaffSidebar items={items} />

      <div
        className="flex min-h-dvh min-w-0 flex-1 flex-col"
      >
        <main className="w-full flex-1 md:px-4">
          <Outlet />
        </main>
        <BottomTabs items={items} className="md:hidden" />
      </div>
    </div>
  )
}

import { NavLink, Outlet } from 'react-router'
import { useMe } from '@/features/auth/hooks'
import { cn } from '@/lib/utils'
import { BottomTabs } from './BottomTabs'
import { isStaffRole, navItemsFor } from './navItems'

/**
 * 로그인한 단원의 공통 레이아웃.
 * - 단원: 모바일 화면 그대로, PC에서는 가운데 480px 폭
 * - 운영진: 모바일은 하단 탭, PC(md 이상)는 왼쪽 메뉴 + 넓은 본문
 */
export function AppShell() {
  const { data: me } = useMe()
  const items = navItemsFor(me?.role)
  const staff = isStaffRole(me?.role)

  return (
    <div className={cn('min-h-dvh', staff && 'md:flex')}>
      {staff && (
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
          <div className="flex h-14 items-center px-6 text-caption font-semibold tracking-widest text-muted-foreground">
            GENTLE BROTHERS
          </div>
          <nav aria-label="주 메뉴" className="flex flex-col">
            {items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className="flex h-11 items-center border-l-2 border-transparent px-6 text-label text-muted-foreground hover:bg-sidebar-accent aria-[current=page]:border-highlight aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-bold aria-[current=page]:text-sidebar-accent-foreground"
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </aside>
      )}

      <div
        className={cn(
          'flex min-h-dvh flex-1 flex-col',
          !staff && 'mx-auto max-w-120 md:border-x md:border-border',
        )}
      >
        <main className={cn('w-full flex-1', staff && 'mx-auto md:max-w-5xl')}>
          <Outlet />
        </main>
        <BottomTabs items={items} className={cn(staff && 'md:hidden')} />
      </div>
    </div>
  )
}

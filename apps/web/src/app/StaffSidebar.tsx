import { ChevronsLeft, ChevronsRight } from 'lucide-react'
import { NavLink } from 'react-router'
import { useWaitingCount } from '@/features/approvals/hooks'
import { useSidebarCollapsed } from '@/features/layout/useSidebarCollapsed'
import { cn } from '@/lib/utils'
import type { NavItem } from './navItems'
import { manageItems } from './staffNav'

const MANAGE_PATH = '/staff'

/**
 * 운영진 PC(md 이상)의 왼쪽 메뉴.
 * 펼치면 240px로 "관리" 아래에 하위 메뉴가 나오고, 접으면 64px 레일에 최상위 메뉴만 남는다.
 */
export function StaffSidebar({ items }: { items: NavItem[] }) {
  const [collapsed, setCollapsed] = useSidebarCollapsed()
  const waiting = useWaitingCount()

  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto border-r border-sidebar-border bg-sidebar md:flex',
        collapsed ? 'w-16' : 'w-60',
      )}
    >
      <div
        className={cn(
          'flex h-14 shrink-0 items-center border-b border-sidebar-border',
          collapsed ? 'justify-center' : 'justify-between pr-2 pl-6',
        )}
      >
        {!collapsed && (
          <span className="text-caption font-semibold tracking-widest text-muted-foreground">
            GENTLE BROTHERS
          </span>
        )}
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? '메뉴 펼치기' : '메뉴 접기'}
          aria-expanded={!collapsed}
          className="flex size-11 items-center justify-center text-muted-foreground outline-none hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {collapsed ? (
            <ChevronsRight aria-hidden className="size-5" />
          ) : (
            <ChevronsLeft aria-hidden className="size-5" />
          )}
        </button>
      </div>

      <nav aria-label="주 메뉴" className="flex flex-col">
        {items.map((item) => {
          const isManage = item.to === MANAGE_PATH
          return (
            <div key={item.to}>
              <NavLink
                to={item.to}
                end={item.to === '/'}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'flex items-center border-l-2 border-transparent text-muted-foreground hover:bg-sidebar-accent aria-[current=page]:font-bold aria-[current=page]:text-foreground',
                  collapsed
                    ? 'h-14 justify-center text-caption aria-[current=page]:border-highlight aria-[current=page]:bg-background'
                    : 'h-12 px-6 text-label',
                  // 펼친 상태의 "관리"는 하위 메뉴가 현재 위치를 보여 주므로 표시선을 쓰지 않는다.
                  !collapsed &&
                    !isManage &&
                    'aria-[current=page]:border-highlight aria-[current=page]:bg-background',
                )}
              >
                {item.label}
              </NavLink>
              {isManage && !collapsed && (
                <div className="flex flex-col pb-1">
                  {manageItems.map((sub) => (
                    <NavLink
                      key={sub.to}
                      to={sub.to}
                      end
                      className="flex h-10 items-center border-l-2 border-transparent pr-6 pl-10 text-label font-medium text-muted-foreground hover:bg-sidebar-accent aria-[current=page]:border-highlight aria-[current=page]:bg-background aria-[current=page]:font-bold aria-[current=page]:text-foreground"
                    >
                      {sub.label}
                      {sub.to === '/staff/approvals' && !!waiting && (
                        <span className="ml-2 bg-primary px-1.5 text-caption font-semibold text-primary-foreground">
                          {waiting}
                        </span>
                      )}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </nav>
    </aside>
  )
}

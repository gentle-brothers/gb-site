import { NavLink } from 'react-router'
import { cn } from '@/lib/utils'
import type { NavItem } from './navItems'

/** 모바일 하단 탭. 활성 탭은 위쪽 표시선(포인트색)과 굵은 글자로 구분한다. */
export function BottomTabs({
  items,
  className,
}: {
  items: NavItem[]
  className?: string
}) {
  return (
    <nav
      aria-label="하단 메뉴"
      className={cn(
        'sticky bottom-0 z-10 flex border-t border-border bg-background pb-[env(safe-area-inset-bottom)]',
        className,
      )}
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          className="relative flex h-16 flex-1 items-center justify-center text-caption text-muted-foreground aria-[current=page]:font-bold aria-[current=page]:text-foreground"
        >
          {({ isActive }) => (
            <>
              <span
                aria-hidden
                className={cn(
                  'absolute inset-x-[22%] top-0 h-0.5',
                  isActive ? 'bg-highlight' : 'bg-transparent',
                )}
              />
              {item.label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

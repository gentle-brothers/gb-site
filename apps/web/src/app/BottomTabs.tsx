import { NavLink } from 'react-router'
import { useUnreadNoticeCount } from '@/features/posts/hooks'
import { cn } from '@/lib/utils'
import { NAV_ICONS } from './navIcons'
import type { NavItem } from './navItems'

/** 모바일 하단 탭. 활성 탭은 위쪽 표시선(포인트색)과 굵은 글자로 구분한다. */
export function BottomTabs({
  items,
  className,
}: {
  items: NavItem[]
  className?: string
}) {
  const unreadNotices = useUnreadNoticeCount()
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
          className="relative flex h-16 flex-1 flex-col items-center justify-center gap-1 text-caption text-muted-foreground aria-[current=page]:font-bold aria-[current=page]:text-foreground"
        >
          {({ isActive }) => {
            const Glyph = NAV_ICONS[item.to]!
            return (
            <>
              <span
                aria-hidden
                className={cn(
                  'absolute inset-x-[22%] top-0 h-0.5',
                  isActive ? 'bg-highlight' : 'bg-transparent',
                )}
              />
              <span className="relative">
                <Glyph aria-hidden strokeWidth={isActive ? 2 : 1.5} className="size-6" />
                {item.to === '/board' && unreadNotices > 0 && (
                  <span role="img" aria-label="안 읽은 공지 있음" className="absolute -top-0.5 -right-1 size-2.5 rounded-full border-2 border-background bg-destructive" />
                )}
              </span>
              {item.label}
            </>
            )
          }}
        </NavLink>
      ))}
    </nav>
  )
}

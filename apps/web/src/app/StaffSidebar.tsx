import {
  AudioLines,
  BadgeCheck,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  ChevronsLeft,
  ChevronsRight,
  CircleUserRound,
  ClipboardCheck,
  FileMusic,
  House,
  Layers,
  ListMusic,
  LogOut,
  MapPin,
  Settings2,
  SlidersHorizontal,
  UserCheck,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { NavLink, useLocation, useNavigate } from 'react-router'
import { useWaitingCount } from '@/features/approvals/hooks'
import { useLogout } from '@/features/auth/hooks'
import { useManageMenuOpen, useSidebarCollapsed } from '@/features/layout/useSidebarCollapsed'
import { cn } from '@/lib/utils'
import type { NavItem } from './navItems'
import { manageGroups, manageItems } from './staffNav'

const MANAGE_PATH = '/staff'

const ICONS: Record<string, LucideIcon> = {
  '/': House,
  '/schedule': CalendarDays,
  '/scores': FileMusic,
  '/staff': Settings2,
  '/me': CircleUserRound,
  '/staff/approvals': UserCheck,
  '/staff/members': Users,
  '/staff/members/new': UserPlus,
  '/staff/promotions': BadgeCheck,
  '/staff/parts': AudioLines,
  '/attendance-requests': ClipboardCheck,
  '/staff/rules': SlidersHorizontal,
  '/staff/venues': MapPin,
  '/staff/part-groups': Layers,
  '/staff/concerts': ListMusic,
}

function Icon({ to, className }: { to: string; className?: string }) {
  const Glyph = ICONS[to]!
  return <Glyph aria-hidden strokeWidth={1.5} className={cn('size-5 shrink-0', className)} />
}

const CURRENT = 'aria-[current=page]:border-highlight aria-[current=page]:bg-background'
const ITEM =
  'flex items-center border-l-2 border-transparent text-muted-foreground outline-none hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset aria-[current=page]:font-bold aria-[current=page]:text-foreground'

/**
 * 운영진 PC(md 이상)의 왼쪽 메뉴.
 * 펼치면 240px이고 "관리"는 하위 메뉴를 펼치고 접는다. 접으면 64px 레일에 최상위 메뉴만 남는다.
 */
export function StaffSidebar({ items }: { items: NavItem[] }) {
  const [collapsed, setCollapsed] = useSidebarCollapsed()
  const [manageOpen, setManageOpen] = useManageMenuOpen()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const logout = useLogout()
  const waiting = useWaitingCount()
  const inManage = pathname === MANAGE_PATH || manageItems.some((item) => pathname.startsWith(item.to))

  const top = (extra: string) =>
    cn(ITEM, CURRENT, collapsed ? 'h-16 flex-col justify-center gap-1 text-caption' : 'h-12 gap-3 px-5 text-label', extra)

  const badge = !!waiting && (
    <span className="bg-primary px-1.5 text-caption font-semibold text-primary-foreground">{waiting}</span>
  )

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
          collapsed ? 'justify-center' : 'justify-between pr-2 pl-5',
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
          // 펼친 상태의 "관리"는 이동하지 않고 하위 메뉴를 펼치고 접는다.
          if (item.to === MANAGE_PATH && !collapsed) {
            const Chevron = manageOpen ? ChevronUp : ChevronDown
            return (
              <div key={item.to}>
                <button
                  type="button"
                  aria-expanded={manageOpen}
                  onClick={() => setManageOpen(!manageOpen)}
                  className={cn(
                    top('w-full text-left'),
                    inManage && 'font-bold text-foreground',
                    inManage && !manageOpen && 'border-highlight bg-background',
                  )}
                >
                  <Icon to={item.to} />
                  <span className="flex-1">{item.label}</span>
                  {!manageOpen && badge}
                  <Chevron aria-hidden className="size-4 shrink-0" />
                </button>
                {manageOpen && (
                  <div className="flex flex-col pb-1">
                    {manageGroups.map((group) => (
                      <div key={group.label} role="group" aria-label={group.label} className="flex flex-col border-t border-sidebar-border py-1.5 first:border-t-0">
                        <p aria-hidden className="pt-1.5 pr-5 pb-1 pl-13 text-caption text-muted-foreground">
                          {group.label}
                        </p>
                        {group.items.map((sub) => (
                          <NavLink key={sub.to} to={sub.to} end className={cn(ITEM, CURRENT, 'h-10 gap-3 pr-5 pl-8 text-label font-medium')}>
                            <Icon to={sub.to} className="size-4.5" />
                            <span className="flex-1">{sub.label}</span>
                            {sub.to === '/staff/approvals' && badge}
                          </NavLink>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          }
          return (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} title={collapsed ? item.label : undefined} className={top('')}>
              <Icon to={item.to} />
              {item.label}
            </NavLink>
          )
        })}
      </nav>

      <button
        type="button"
        disabled={logout.isPending}
        title={collapsed ? '로그아웃' : undefined}
        onClick={() => logout.mutate(undefined, { onSuccess: () => navigate('/login', { replace: true }) })}
        className={cn(top('mt-auto shrink-0 border-t border-t-sidebar-border'), collapsed ? 'w-full' : 'w-full text-left')}
      >
        <LogOut aria-hidden strokeWidth={1.5} className="size-5 shrink-0" />
        로그아웃
      </button>
    </aside>
  )
}

import {
  AudioLines,
  BadgeCheck,
  CalendarDays,
  CircleUserRound,
  ClipboardCheck,
  FileMusic,
  House,
  Layers,
  ListMusic,
  MapPin,
  Settings2,
  SlidersHorizontal,
  Ticket,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'

/** 메뉴 경로별 아이콘. PC 왼쪽 메뉴와 모바일 하단 탭이 같이 쓴다. */
export const NAV_ICONS: Record<string, LucideIcon> = {
  '/': House,
  '/schedule': CalendarDays,
  '/scores': FileMusic,
  '/staff': Settings2,
  '/me': CircleUserRound,
  '/staff/invites': Ticket,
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


import { Role } from '@gentle-brothers/shared'

export interface NavItem {
  label: string
  to: string
}

export const isStaffRole = (role: Role | undefined) =>
  role === Role.STAFF || role === Role.ADMIN

/** 단원은 5개 탭. 운영진은 "출석" 자리에 "관리"를 둔다. (출석은 홈의 입장 버튼으로 한다) */
export function navItemsFor(role: Role | undefined): NavItem[] {
  if (isStaffRole(role)) {
    return [
      { label: '홈', to: '/' },
      { label: '일정', to: '/schedule' },
      { label: '악보', to: '/scores' },
      { label: '관리', to: '/staff' },
      { label: '내 정보', to: '/me' },
    ]
  }
  return [
    { label: '홈', to: '/' },
    { label: '일정', to: '/schedule' },
    { label: '출석', to: '/attendance' },
    { label: '악보', to: '/scores' },
    { label: '내 정보', to: '/me' },
  ]
}

import { MemberType, Role } from '@gentle-brothers/shared'

export interface NavItem {
  label: string
  to: string
}

export const isStaffRole = (role: Role | undefined) =>
  role === Role.STAFF || role === Role.ADMIN

/** 신입은 연습 일정에 필요한 기능만 쓴다(기획서 4.1.1.1). 운영진 이상은 신분과 관계없다. */
export const isNewMember = (me: { role: Role; memberType: MemberType } | null | undefined) =>
  me?.memberType === MemberType.NEW && !isStaffRole(me.role)

/** 운영진은 "관리"가 있어 5개, 단원은 4개. 출석은 홈의 입장 버튼으로 하고 기록은 내 정보에서 본다. */
export function navItemsFor(role: Role | undefined, newMember = false): NavItem[] {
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
    ...(newMember ? [] : [{ label: '악보', to: '/scores' }]),
    { label: '내 정보', to: '/me' },
  ]
}

import { MemberStatus, MemberType, Position, Role } from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';

/**
 * 일정 권한 (ST-04, 2026-12-16 결정).
 * - 전체 대상 일정: 운영진(회장단)과 관리자.
 * - 파트 일정: 파트장, 악장, 수석, 부수석이 자기 파트가 하나 이상 대상에 들어갈 때 만든다. 관리자는 제한 없음.
 * - 수정과 취소: 운영진과 관리자는 모든 일정, 파트 담당은 자기 파트가 대상인 파트 일정.
 * 신입, 휴단 단원은 직책이 있어도 파트 담당이 아니다.
 */
const LEADING_POSITIONS: string[] = [Position.CONCERTMASTER, Position.PRINCIPAL, Position.ASSISTANT_PRINCIPAL];

type Subject = Pick<AuthUser, 'role' | 'status' | 'memberType' | 'partId' | 'isPartLeader' | 'position'>;

export const isAdmin = (user: Subject) => user.role === Role.ADMIN;
export const isStaff = (user: Subject) => user.role === Role.STAFF || user.role === Role.ADMIN;

/** 파트 일정을 맡는 파트. 담당이 아니면 null */
export function leadingPartId(user: Subject): string | null {
  if (user.status !== MemberStatus.ACTIVE || user.memberType !== MemberType.REGULAR) return null;
  if (!user.partId) return null;
  return user.isPartLeader || LEADING_POSITIONS.includes(user.position) ? user.partId : null;
}

interface Target {
  targetScope: 'ALL' | 'PARTS';
  partIds: string[];
}

export function canCreate(user: Subject, target: Target) {
  if (target.targetScope === 'ALL') return isStaff(user);
  if (isAdmin(user)) return true;
  const mine = leadingPartId(user);
  return mine !== null && target.partIds.includes(mine);
}

/** 지금 있는 일정을 고치거나 취소할 수 있는지 */
export function canManage(user: Subject, event: Target) {
  if (isStaff(user)) return true;
  const mine = leadingPartId(user);
  return event.targetScope === 'PARTS' && mine !== null && event.partIds.includes(mine);
}

/**
 * 출석 현황을 볼 수 있는 범위 (ST-05, 2026-12-17 결정). 볼 수 없으면 null.
 * 운영진은 모두 본다. 파트 일정은 만든 사람이 그 일정 전체를, 대상 파트의 다른 파트 담당은 자기 파트만 본다.
 */
export function attendanceViewScope(
  user: Subject & Pick<AuthUser, 'id'>,
  event: Target & { createdById: string },
): 'ALL' | 'MY_PART' | null {
  if (isStaff(user)) return 'ALL';
  if (event.targetScope !== 'PARTS') return null;
  if (event.createdById === user.id) return 'ALL';
  return canManage(user, event) ? 'MY_PART' : null;
}

/**
 * 수정 결과(next)를 저장해도 되는지. canManage를 먼저 통과해야 한다.
 * 전체 일정을 파트 일정으로 바꾸는 것은 파트 일정을 만드는 것이므로 만들기 권한이 필요하고,
 * 운영진은 이미 있는 파트 일정의 대상은 바꿀 수 있다.
 */
export function canSave(user: Subject, current: Target, next: Target) {
  if (next.targetScope === 'ALL') return isStaff(user);
  if (current.targetScope === 'PARTS' && isStaff(user)) return true;
  return canCreate(user, next);
}

/** 신입은 연습만 본다. 운영진 이상은 신분과 관계없이 모두 본다. */
export const rehearsalOnly = (user: Subject) => user.memberType === MemberType.NEW && !isStaff(user);

/** 일정 대상 단원의 조회 조건. shared의 isEventTarget과 같은 조건이다. */
export const targetMembersWhere = (event: Target & { type: string }) => ({
  status: MemberStatus.ACTIVE,
  ...(event.type === 'REHEARSAL' ? {} : { memberType: MemberType.REGULAR }),
  ...(event.targetScope === 'PARTS' ? { partId: { in: event.partIds } } : {}),
});

import { MemberStatus, PostKind, Role } from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';

type Subject = Pick<AuthUser, 'id' | 'role' | 'status' | 'partId'>;

/** 운영진(회장단)과 관리자 */
export const isStaff = (user: Pick<AuthUser, 'role'>) => user.role === Role.STAFF || user.role === Role.ADMIN;

/** 글의 대상. targetScope가 ALL이면 partIds는 비어 있다. */
export interface PostTarget {
  targetScope: 'ALL' | 'PARTS';
  partIds: string[];
}

/**
 * 글을 볼 수 있는 범위 (기획서 4.7). 운영진 이상은 모두, 그 밖은 전체 대상 글, 내 파트가 대상인 글, 내가 쓴 글.
 * 목록 조회 조건과 canSee는 같은 규칙이어야 한다.
 */
export function visibleWhere(user: Subject) {
  if (isStaff(user)) return {};
  return {
    OR: [
      { authorId: user.id },
      { targetScope: 'ALL' as const },
      ...(user.partId ? [{ targetParts: { some: { partId: user.partId } } }] : []),
    ],
  };
}

export function canSee(user: Subject, post: PostTarget & { authorId: string }) {
  if (isStaff(user) || post.authorId === user.id) return true;
  if (post.targetScope === 'ALL') return true;
  return user.partId !== null && post.partIds.includes(user.partId);
}

/** 대상이 되는 단원인지. 공지 읽음 기록은 대상에게만 남긴다. */
export function isPostTarget(user: Pick<AuthUser, 'partId'>, post: PostTarget) {
  if (post.targetScope === 'ALL') return true;
  return user.partId !== null && post.partIds.includes(user.partId);
}

/** 공지는 운영진 이상, 소식은 활동 중인 단원이 쓴다. */
export function canWrite(user: Subject, kind: PostKind) {
  if (kind === PostKind.NOTICE) return isStaff(user);
  return user.status === MemberStatus.ACTIVE;
}

/**
 * 소식 대상으로 고를 수 있는지. 운영진은 어느 파트든, 단원은 전체이거나 자기 파트 하나뿐이다.
 * 다른 파트에 글을 보내 소음을 만들지 못하게 하려는 제한이다.
 */
export function canTarget(user: Subject, target: PostTarget) {
  if (isStaff(user) || target.targetScope === 'ALL') return true;
  return user.partId !== null && target.partIds.length === 1 && target.partIds[0] === user.partId;
}

/** 고치는 것은 작성자만, 지우는 것은 작성자와 운영진 */
export const canEdit = (user: Pick<AuthUser, 'id'>, post: { authorId: string }) => post.authorId === user.id;
export const canDelete = (user: Subject, post: { authorId: string }) => isStaff(user) || post.authorId === user.id;

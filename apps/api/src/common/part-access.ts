import { ForbiddenException } from '@nestjs/common';
import { ApiErrorCode, Role } from '@gentle-brothers/shared';
import type { AuthUser } from './current-user.decorator.js';

type Subject = Pick<AuthUser, 'role' | 'status' | 'partId' | 'isPartLeader'>;

/** 운영진 이상인가. 파트 범위 제한을 받지 않는다. */
export const isStaff = (user: Pick<AuthUser, 'role'>) =>
  user.role === Role.STAFF || user.role === Role.ADMIN;

/**
 * 파트장으로 일할 수 있는가. 휴단 중이거나 소속 파트가 없으면 파트장 권한을 쓰지 않는다
 * (휴단 단원은 모든 일정의 대상에서 빠지므로, 신청을 처리할 수도 없다).
 */
export const isActivePartLeader = (user: Subject) =>
  user.isPartLeader && user.status === 'ACTIVE' && user.partId !== null;

/** 이 사용자가 그 파트의 데이터에 접근할 수 있는가. 운영진 이상은 모두, 파트장은 자기 파트만. */
export const canAccessPart = (user: Subject, partId: string | null | undefined) => {
  if (isStaff(user)) return true;
  return isActivePartLeader(user) && !!partId && user.partId === partId;
};

/** 서비스에서 대상 자원의 파트를 알아낸 뒤 호출한다. 접근할 수 없으면 403 PART_SCOPE_FORBIDDEN. */
export function assertPartAccess(user: Subject, partId: string | null | undefined): void {
  if (canAccessPart(user, partId)) return;
  throw new ForbiddenException({
    code: ApiErrorCode.PART_SCOPE_FORBIDDEN,
    message: '자기 파트의 데이터만 볼 수 있어요',
  });
}

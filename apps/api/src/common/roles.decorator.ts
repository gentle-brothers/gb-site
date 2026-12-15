import { SetMetadata } from '@nestjs/common';
import type { Role } from '@gentle-brothers/shared';

export const ROLES_KEY = 'minRole';

/**
 * 이 엔드포인트를 쓸 수 있는 가장 낮은 권한. MEMBER < STAFF < ADMIN 순으로 높아진다.
 * 예: `@Roles(Role.STAFF)`는 운영진과 관리자가 쓸 수 있다. 표시가 없으면 로그인만 하면 된다.
 */
export const Roles = (minRole: Role) => SetMetadata(ROLES_KEY, minRole);

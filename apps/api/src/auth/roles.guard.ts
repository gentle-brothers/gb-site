import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiErrorCode, Role } from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import { isActivePartLeader } from '../common/part-access.js';
import { ALLOW_PART_LEADER_KEY } from '../common/part-leader.decorator.js';
import { IS_PUBLIC_KEY } from '../common/public.decorator.js';
import { ROLES_KEY } from '../common/roles.decorator.js';

const RANK: Record<Role, number> = {
  [Role.MEMBER]: 0,
  [Role.STAFF]: 1,
  [Role.ADMIN]: 2,
};

const DENIED_MESSAGE: Record<Role, string> = {
  [Role.MEMBER]: '로그인한 단원이면 쓸 수 있어요',
  [Role.STAFF]: '운영진만 쓸 수 있어요',
  [Role.ADMIN]: '관리자만 쓸 수 있어요',
};

/**
 * 전역 가드 3단계(권한). MemberAccessGuard가 채운 최신 권한으로 @Roles()를 검사한다.
 * 관리자는 모든 엔드포인트, 운영진은 관리자 전용(`@Roles(Role.ADMIN)`)을 뺀 모든 엔드포인트를 쓴다.
 * 운영진 전용이라도 `@AllowPartLeader()`가 붙어 있으면 활동 중인 파트장도 통과한다(범위는 PartScopeGuard가 본다).
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, targets)) {
      return true;
    }
    const minRole = this.reflector.getAllAndOverride<Role | undefined>(ROLES_KEY, targets);
    if (!minRole) return true;

    const user = context.switchToHttp().getRequest<{ user?: AuthUser }>().user;
    if (!user) throw new UnauthorizedException();
    if (RANK[user.role] < RANK[minRole]) {
      const leaderAllowed =
        minRole === Role.STAFF &&
        this.reflector.getAllAndOverride<boolean | undefined>(ALLOW_PART_LEADER_KEY, targets) === true &&
        isActivePartLeader(user);
      if (leaderAllowed) return true;
      throw new ForbiddenException({
        code: ApiErrorCode.ROLE_REQUIRED,
        message: DENIED_MESSAGE[minRole],
      });
    }
    return true;
  }
}

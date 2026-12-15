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
import { IS_PUBLIC_KEY } from '../common/public.decorator.js';
import { ROLES_KEY } from '../common/roles.decorator.js';

const RANK: Record<Role, number> = {
  [Role.MEMBER]: 0,
  [Role.STAFF]: 1,
  [Role.ADMIN]: 2,
};

/** 전역 가드 3단계(권한). MemberAccessGuard가 채운 최신 권한으로 @Roles()를 검사한다. */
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
      throw new ForbiddenException({
        code: ApiErrorCode.ROLE_REQUIRED,
        message: '운영진만 쓸 수 있어요',
      });
    }
    return true;
  }
}

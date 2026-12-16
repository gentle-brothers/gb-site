import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthUser } from '../common/current-user.decorator.js';
import { assertPartAccess } from '../common/part-access.js';
import { PART_SCOPE_KEY, type PartScopeSource } from '../common/part-leader.decorator.js';
import { IS_PUBLIC_KEY } from '../common/public.decorator.js';

type ScopedRequest = {
  user?: AuthUser;
  params?: Record<string, unknown>;
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
};

/**
 * 전역 가드 4단계(파트장 범위). RolesGuard 다음에 실행한다.
 * `@PartScope()`가 붙은 엔드포인트에서 요청의 파트 id가 파트장 본인의 파트인지 확인한다.
 * 파트 id가 요청에 없거나 형식이 다르면 통과시키지 않는다(범위를 확인할 수 없으므로 거절).
 */
@Injectable()
export class PartScopeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, targets)) return true;
    const scope = this.reflector.getAllAndOverride<PartScopeSource | undefined>(PART_SCOPE_KEY, targets);
    if (!scope) return true;

    const request = context.switchToHttp().getRequest<ScopedRequest>();
    if (!request.user) throw new UnauthorizedException();
    const value = request[scope.in]?.[scope.key];
    assertPartAccess(request.user, typeof value === 'string' ? value : null);
    return true;
  }
}

import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Role } from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import { IS_PUBLIC_KEY } from '../common/public.decorator.js';
import { ACCESS_COOKIE } from './auth.constants.js';

interface AccessPayload {
  sub: string;
  role: Role;
}

type AuthRequest = {
  cookies?: Record<string, string | undefined>;
  /** 이 가드는 토큰의 id와 role만 채운다. 상태와 신분은 MemberAccessGuard가 DB에서 읽어 채운다. */
  user?: Pick<AuthUser, 'id' | 'role'>;
};

/** 전역 가드 1단계(로그인). @Public()이 아닌 모든 엔드포인트는 유효한 액세스 토큰 쿠키가 필요하다. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(
      IS_PUBLIC_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthRequest>();
    const token = request.cookies?.[ACCESS_COOKIE];
    if (!token) throw new UnauthorizedException();

    try {
      const payload = await this.jwt.verifyAsync<AccessPayload>(token, {
        algorithms: ['HS256'],
      });
      request.user = { id: payload.sub, role: payload.role };
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}

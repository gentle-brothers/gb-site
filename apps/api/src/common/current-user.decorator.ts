import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { MemberStatus, MemberType, Role } from '@gentle-brothers/shared';

/** 토큰에서 읽은 로그인 정보. MemberAccessGuard를 지난 뒤에는 DB의 최신 값으로 채워진다. */
export interface AuthUser {
  id: string;
  role: Role;
  status: MemberStatus;
  memberType: MemberType;
  /** 소속 파트. 승인 전 단원은 비어 있다. */
  partId: string | null;
  isPartLeader: boolean;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const request = ctx.switchToHttp().getRequest<{ user: AuthUser }>();
    return request.user;
  },
);

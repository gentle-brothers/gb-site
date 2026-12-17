import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ApiErrorCode,
  MemberStatus,
  MemberType,
  Role,
} from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import {
  ALLOW_NEW_MEMBER_KEY,
  ALLOW_PENDING_KEY,
} from '../common/member-access.decorator.js';
import { IS_PUBLIC_KEY } from '../common/public.decorator.js';
import { MembersService } from '../members/members.service.js';

type AccessRequest = { user?: Partial<AuthUser> };

/**
 * 전역 가드 2단계(승인 상태와 신분). AuthGuard 다음에 실행한다.
 * 토큰은 15분 동안 유효하므로 상태와 권한은 요청마다 DB에서 읽어 탈단, 권한 변경이 바로 반영되게 한다.
 *
 * - 탈단(LEFT): 항상 거절
 * - 승인 대기(PENDING): @AllowPending()인 엔드포인트만 허용
 * - 신입(NEW): @AllowNewMember()인 엔드포인트만 허용(허용 목록 방식). 운영진 이상은 신분과 관계없이 쓴다.
 */
@Injectable()
export class MemberAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly members: MembersService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const flag = (key: string) =>
      this.reflector.getAllAndOverride<boolean | undefined>(key, [
        context.getHandler(),
        context.getClass(),
      ]) === true;

    if (flag(IS_PUBLIC_KEY)) return true;

    const request = context.switchToHttp().getRequest<AccessRequest>();
    const tokenUser = request.user;
    if (!tokenUser?.id) throw new UnauthorizedException();

    const member = await this.members.findAccessState(tokenUser.id);
    if (!member) throw new UnauthorizedException();

    request.user = {
      id: member.id,
      role: member.role,
      status: member.status,
      memberType: member.memberType,
      partId: member.partId,
      isPartLeader: member.isPartLeader,
      position: member.position,
    };

    if (member.status === MemberStatus.LEFT) {
      throw new ForbiddenException({
        code: ApiErrorCode.MEMBER_LEFT,
        message: '탈단한 단원은 이용할 수 없어요',
      });
    }

    if (member.status === MemberStatus.PENDING) {
      if (flag(ALLOW_PENDING_KEY)) return true;
      throw new ForbiddenException({
        code: ApiErrorCode.MEMBER_NOT_ACTIVE,
        message: '운영진이 가입을 승인하면 이용할 수 있어요',
        details: { memberStatus: member.status },
      });
    }

    // 초대 코드로 연결했지만 남은 정보와 동의를 아직 적지 않은 단원
    if (member.privacyConsentedAt === null && !flag(ALLOW_PENDING_KEY)) {
      throw new ForbiddenException({
        code: ApiErrorCode.INFO_REQUIRED,
        message: '남은 정보를 적으면 이용할 수 있어요',
      });
    }

    const isStaff = member.role === Role.STAFF || member.role === Role.ADMIN;
    if (member.memberType === MemberType.NEW && !isStaff && !flag(ALLOW_NEW_MEMBER_KEY)) {
      throw new ForbiddenException({
        code: ApiErrorCode.MEMBER_NOT_REGULAR,
        message: '정단원이 되면 이용할 수 있어요',
      });
    }
    return true;
  }
}

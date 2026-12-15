import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
} from '@nestjs/common';
import { AuthProvider } from '@gentle-brothers/shared';
import { AllowNewMember, AllowPending } from '../common/member-access.decorator.js';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { AuthService } from './auth.service.js';

const PROVIDERS: Record<string, AuthProvider> = {
  kakao: AuthProvider.KAKAO,
  google: AuthProvider.GOOGLE,
};

/** 내 정보 화면의 "로그인 수단 연결" 목록과 해제. */
@AllowPending()
@AllowNewMember()
@Controller('auth/accounts')
export class AccountsController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    return { items: await this.auth.listAccounts(user.id) };
  }

  @Delete(':provider')
  @HttpCode(204)
  async unlink(
    @CurrentUser() user: AuthUser,
    @Param('provider') provider: string,
  ) {
    const parsed = PROVIDERS[provider];
    if (!parsed) throw new BadRequestException('지원하지 않는 로그인 수단이에요');
    await this.auth.unlinkAccount(user.id, parsed);
  }
}

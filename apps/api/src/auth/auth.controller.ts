import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MemberStatus } from '@gentle-brothers/shared';
import type { Request, Response } from 'express';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { Public } from '../common/public.decorator.js';
import { MembersService } from '../members/members.service.js';
import { AuthCookieService } from './auth-cookie.service.js';
import { OAUTH_STATE_COOKIE, REFRESH_COOKIE } from './auth.constants.js';
import { AuthService } from './auth.service.js';
import { KakaoService } from './kakao.service.js';
import { TokenService } from './token.service.js';

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

@Controller('auth')
export class AuthController {
  constructor(
    private readonly kakao: KakaoService,
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
    private readonly cookies: AuthCookieService,
    private readonly members: MembersService,
    private readonly config: ConfigService,
  ) {}

  /** web이 이 경로로 이동하면 카카오 로그인 화면으로 보낸다. */
  @Public()
  @Get('kakao')
  start(@Res() res: Response) {
    const state = randomBytes(16).toString('base64url');
    this.cookies.setOAuthState(res, state);
    res.redirect(this.kakao.buildAuthorizeUrl(state));
  }

  @Public()
  @Get('kakao/callback')
  async callback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const webOrigin = this.config.getOrThrow<string>('WEB_ORIGIN');
    const expected = (req.cookies as Record<string, string | undefined>)[
      OAUTH_STATE_COOKIE
    ];
    this.cookies.clearOAuthState(res);

    // 사용자가 동의 화면에서 취소했거나, state가 맞지 않으면(CSRF 의심) 로그인 화면으로 돌려보낸다.
    if (error || !code) return res.redirect(`${webOrigin}/login?error=cancelled`);
    if (!state || !expected || !safeEqual(state, expected)) {
      return res.redirect(`${webOrigin}/login?error=invalid_state`);
    }

    const profile = await this.kakao.fetchProfile(code);
    const member = await this.auth.findOrCreateMemberByKakao(profile);
    if (member.status === MemberStatus.LEFT) {
      return res.redirect(`${webOrigin}/login?error=left`);
    }

    this.cookies.setTokens(res, await this.tokens.issue(member));
    const next = member.status === MemberStatus.PENDING ? '/signup' : '/';
    return res.redirect(`${webOrigin}${next}`);
  }

  @Public()
  @Post('refresh')
  @HttpCode(204)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const raw = (req.cookies as Record<string, string | undefined>)[REFRESH_COOKIE];
    if (!raw) {
      this.cookies.clearTokens(res);
      throw new UnauthorizedException();
    }
    try {
      this.cookies.setTokens(res, await this.tokens.rotate(raw));
    } catch (e) {
      this.cookies.clearTokens(res);
      throw e;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const raw = (req.cookies as Record<string, string | undefined>)[REFRESH_COOKIE];
    if (raw) await this.tokens.revoke(raw);
    this.cookies.clearTokens(res);
  }

  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    const member = await this.members.findById(user.id);
    if (!member) throw new NotFoundException();
    return {
      id: member.id,
      name: member.name,
      role: member.role,
      status: member.status,
      partId: member.partId,
      isPartLeader: member.isPartLeader,
    };
  }
}

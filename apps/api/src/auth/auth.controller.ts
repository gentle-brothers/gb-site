import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  ConflictException,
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
import { AuthProvider, MemberStatus } from '@gentle-brothers/shared';
import type { Request, Response } from 'express';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { AllowNewMember, AllowPending } from '../common/member-access.decorator.js';
import { Public } from '../common/public.decorator.js';
import { MembersService } from '../members/members.service.js';
import { AuthCookieService } from './auth-cookie.service.js';
import {
  OAUTH_LINK_COOKIE,
  OAUTH_STATE_COOKIE,
  REFRESH_COOKIE,
} from './auth.constants.js';
import { AuthService } from './auth.service.js';
import { GoogleService } from './google.service.js';
import { KakaoService } from './kakao.service.js';
import type { OAuthClient } from './oauth.types.js';
import { TokenService } from './token.service.js';

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

interface CallbackQuery {
  code?: string;
  state?: string;
  error?: string;
}

const cookiesOf = (req: Request) =>
  req.cookies as Record<string, string | undefined>;

/** 로그인, 세션, 내 정보는 승인 전과 신입도 써야 한다. */
@AllowPending()
@AllowNewMember()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly kakao: KakaoService,
    private readonly google: GoogleService,
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
    private readonly cookies: AuthCookieService,
    private readonly members: MembersService,
    private readonly config: ConfigService,
  ) {}

  // ── 로그인 시작 (web이 이 경로로 이동하면 해당 로그인 화면으로 보낸다) ──

  @Public()
  @Get('kakao')
  startKakao(@Res() res: Response) {
    this.redirectToProvider(this.kakao, res);
  }

  @Public()
  @Get('google')
  startGoogle(@Res() res: Response) {
    this.redirectToProvider(this.google, res);
  }

  // ── 계정 연결 시작 (로그인 필요. 기본 가드가 막는다) ──

  @Get('kakao/link')
  async linkKakao(@CurrentUser() user: AuthUser, @Res() res: Response) {
    await this.startLink(AuthProvider.KAKAO, this.kakao, user, res);
  }

  @Get('google/link')
  async linkGoogle(@CurrentUser() user: AuthUser, @Res() res: Response) {
    await this.startLink(AuthProvider.GOOGLE, this.google, user, res);
  }

  // ── 콜백 (로그인과 연결이 같은 주소를 쓴다. 연결 쿠키가 있으면 연결로 처리) ──

  @Public()
  @Get('kakao/callback')
  callbackKakao(
    @Query() query: CallbackQuery,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.handleCallback(AuthProvider.KAKAO, this.kakao, query, req, res);
  }

  @Public()
  @Get('google/callback')
  callbackGoogle(
    @Query() query: CallbackQuery,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    return this.handleCallback(AuthProvider.GOOGLE, this.google, query, req, res);
  }

  // ── 세션 ──

  @Public()
  @Post('refresh')
  @HttpCode(204)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const raw = cookiesOf(req)[REFRESH_COOKIE];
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
    const raw = cookiesOf(req)[REFRESH_COOKIE];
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
      memberType: member.memberType,
      partId: member.partId,
      isPartLeader: member.isPartLeader,
    };
  }

  // ── 내부 ──

  private redirectToProvider(client: OAuthClient, res: Response) {
    const state = randomBytes(16).toString('base64url');
    this.cookies.setOAuthState(res, state);
    res.redirect(client.buildAuthorizeUrl(state));
  }

  private async startLink(
    provider: AuthProvider,
    client: OAuthClient,
    user: AuthUser,
    res: Response,
  ) {
    this.cookies.setOAuthLink(res, await this.tokens.signLinkToken(user.id, provider));
    this.redirectToProvider(client, res);
  }

  private async handleCallback(
    provider: AuthProvider,
    client: OAuthClient,
    { code, state, error }: CallbackQuery,
    req: Request,
    res: Response,
  ) {
    const webOrigin = this.config.getOrThrow<string>('WEB_ORIGIN');
    const cookies = cookiesOf(req);
    const expectedState = cookies[OAUTH_STATE_COOKIE];
    const linkToken = cookies[OAUTH_LINK_COOKIE];
    this.cookies.clearOAuthState(res);

    // 연결 흐름이면 결과를 내 정보 화면에서, 로그인 흐름이면 로그인 화면에서 보여준다.
    const back = (key: string) =>
      res.redirect(`${webOrigin}${linkToken ? '/me' : '/login'}?error=${key}`);

    // 사용자가 동의 화면에서 취소했거나, state가 맞지 않으면(CSRF 의심) 되돌려 보낸다.
    if (error || !code) return back('cancelled');
    if (!state || !expectedState || !safeEqual(state, expectedState)) {
      return back('invalid_state');
    }

    let profile;
    try {
      profile = await client.fetchProfile(code);
    } catch {
      return back('provider_failed');
    }

    if (linkToken) {
      const memberId = await this.tokens.verifyLinkToken(linkToken, provider);
      if (!memberId) return back('link_expired');
      try {
        await this.auth.linkAccount(memberId, provider, profile);
      } catch (e) {
        if (e instanceof ConflictException) {
          const body = e.getResponse() as { code: string };
          return back(body.code);
        }
        throw e;
      }
      return res.redirect(`${webOrigin}/me?linked=${provider.toLowerCase()}`);
    }

    const member = await this.auth.findOrCreateMember(provider, profile);
    if (member.status === MemberStatus.LEFT) return back('left');

    this.cookies.setTokens(res, await this.tokens.issue(member));
    const next = member.status === MemberStatus.PENDING ? '/signup' : '/';
    return res.redirect(`${webOrigin}${next}`);
  }
}

import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  ConflictException,
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  NotFoundException,
  Post,
  Put,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiErrorCode,
  AuthProvider,
  MemberStatus,
  contactSchema,
  onboardingSchema,
  redeemInviteSchema,
  type RedeemInviteRequest,
} from '@gentle-brothers/shared';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { AllowNewMember, AllowBeforeInfo } from '../common/member-access.decorator.js';
import { Public } from '../common/public.decorator.js';
import { InvitesService } from '../members/invites.service.js';
import { MembersService } from '../members/members.service.js';
import { AuthCookieService } from './auth-cookie.service.js';
import {
  INVITE_COOKIE,
  OAUTH_LINK_COOKIE,
  OAUTH_STATE_COOKIE,
  REFRESH_COOKIE,
} from './auth.constants.js';
import { AuthService } from './auth.service.js';
import { GoogleService } from './google.service.js';
import { KakaoService } from './kakao.service.js';
import type { OAuthClient } from './oauth.types.js';
import { TokenService } from './token.service.js';
import { StorageService } from '../storage/storage.service.js';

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

/** 로그인, 세션, 내 정보는 남은 정보를 적기 전과 신입도 써야 한다. */
@AllowBeforeInfo()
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
    private readonly invites: InvitesService,
    private readonly storage: StorageService,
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
    this.cookies.clearInvite(res);
  }

  /** 초대 코드 확인. 로그인 직후 받은 임시 쿠키의 계정을 코드의 단원에 연결하고 로그인한다. */
  @Public()
  @Post('invite')
  @HttpCode(204)
  async redeem(
    @Body({ schema: redeemInviteSchema }) body: RedeemInviteRequest,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ticket = cookiesOf(req)[INVITE_COOKIE];
    const account = ticket ? await this.tokens.verifyInviteTicket(ticket) : null;
    if (!account) {
      throw new BadRequestException({
        code: ApiErrorCode.INVITE_SESSION_EXPIRED,
        message: '시간이 지났어요. 다시 로그인해 주세요',
      });
    }
    const member = await this.invites.redeem(account, body.code);
    this.cookies.clearInvite(res);
    this.cookies.setTokens(res, await this.tokens.issue(member));
  }

  @Get('profile')
  profile(@CurrentUser() user: AuthUser) {
    return this.invites.onboardingInfo(user.id);
  }

  @Put('profile')
  @HttpCode(204)
  async completeProfile(
    @CurrentUser() user: AuthUser,
    @Body({ schema: onboardingSchema }) body: z.output<typeof onboardingSchema>,
  ) {
    await this.invites.completeOnboarding(user.id, body);
  }

  @Patch('profile')
  @HttpCode(204)
  async updateContact(
    @CurrentUser() user: AuthUser,
    @Body({ schema: contactSchema }) body: z.output<typeof contactSchema>,
  ) {
    await this.invites.updateContact(user.id, body);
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
      partName: member.part?.name ?? null,
      partAbbreviation: member.part?.abbreviation ?? null,
      avatarUrl: this.storage.urlOf(member.avatarKey),
      position: member.position,
      isPartLeader: member.isPartLeader,
      needsInfo: member.privacyConsentedAt === null,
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

    const member = await this.auth.findMember(provider, profile);
    // 처음 보는 계정(이전 방식의 승인 대기 포함)은 초대 코드를 확인해야 한다.
    if (!member) {
      this.cookies.clearTokens(res);
      this.cookies.setInvite(res, await this.tokens.signInviteTicket(provider, profile.id));
      return res.redirect(`${webOrigin}/invite`);
    }
    if (member.status === MemberStatus.LEFT) return back('left');

    this.cookies.setTokens(res, await this.tokens.issue(member));
    return res.redirect(`${webOrigin}/`);
  }
}

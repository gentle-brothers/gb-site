import { ConflictException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import type { MembersService } from '../members/members.service.js';
import type { AuthCookieService } from './auth-cookie.service.js';
import { OAUTH_LINK_COOKIE, OAUTH_STATE_COOKIE } from './auth.constants.js';
import { AuthController } from './auth.controller.js';
import type { AuthService } from './auth.service.js';
import type { GoogleService } from './google.service.js';
import type { KakaoService } from './kakao.service.js';
import type { TokenService } from './token.service.js';

const WEB = 'http://localhost:5173';

describe('AuthController 콜백', () => {
  const google = { fetchProfile: vi.fn(), buildAuthorizeUrl: vi.fn() };
  const auth = { findMember: vi.fn(), linkAccount: vi.fn() };
  const tokens = { issue: vi.fn(), verifyLinkToken: vi.fn(), signLinkToken: vi.fn(), signInviteTicket: vi.fn() };
  const cookies = { setTokens: vi.fn(), clearOAuthState: vi.fn(), setOAuthState: vi.fn(), setOAuthLink: vi.fn(), setInvite: vi.fn(), clearTokens: vi.fn() };
  const res = { redirect: vi.fn() };
  let controller: AuthController;

  const call = (
    cookieJar: Record<string, string>,
    query: { code?: string; state?: string; error?: string } = { code: 'c', state: 's' },
  ) =>
    controller.callbackGoogle(query, { cookies: cookieJar } as unknown as Request, res as unknown as Response);

  beforeEach(() => {
    vi.resetAllMocks();
    controller = new AuthController(
      {} as KakaoService,
      google as unknown as GoogleService,
      auth as unknown as AuthService,
      tokens as unknown as TokenService,
      cookies as unknown as AuthCookieService,
      {} as MembersService,
      { getOrThrow: () => WEB } as unknown as ConfigService,
      {} as never,
    );
    google.fetchProfile.mockResolvedValue({ id: 'g1', nickname: 'Kim' });
  });

  describe('연결 흐름 (연결 쿠키 있음)', () => {
    const jar = { [OAUTH_STATE_COOKIE]: 's', [OAUTH_LINK_COOKIE]: 'link-token' };

    it('성공하면 새 세션을 만들지 않고 내 정보 화면으로 돌아간다', async () => {
      tokens.verifyLinkToken.mockResolvedValue('m1');
      await call(jar);
      expect(auth.linkAccount).toHaveBeenCalledWith('m1', 'GOOGLE', { id: 'g1', nickname: 'Kim' });
      expect(tokens.issue).not.toHaveBeenCalled();
      expect(res.redirect).toHaveBeenCalledWith(`${WEB}/me?linked=google`);
    });

    it('이미 다른 단원에 연결된 계정이면 안내 코드와 함께 돌아간다', async () => {
      tokens.verifyLinkToken.mockResolvedValue('m1');
      auth.linkAccount.mockRejectedValue(
        new ConflictException({ code: 'ACCOUNT_ALREADY_LINKED', message: 'x' }),
      );
      await call(jar);
      expect(res.redirect).toHaveBeenCalledWith(`${WEB}/me?error=ACCOUNT_ALREADY_LINKED`);
    });

    it('연결 토큰이 만료/위조면 link_expired', async () => {
      tokens.verifyLinkToken.mockResolvedValue(null);
      await call(jar);
      expect(auth.linkAccount).not.toHaveBeenCalled();
      expect(res.redirect).toHaveBeenCalledWith(`${WEB}/me?error=link_expired`);
    });

    it('state가 맞지 않으면 연결하지 않는다', async () => {
      await call(jar, { code: 'c', state: 'other' });
      expect(google.fetchProfile).not.toHaveBeenCalled();
      expect(res.redirect).toHaveBeenCalledWith(`${WEB}/me?error=invalid_state`);
    });
  });

  describe('로그인 흐름', () => {
    const jar = { [OAUTH_STATE_COOKIE]: 's' };

    it.each([null, { id: 'm9', status: 'PENDING' }])('연결된 단원이 없으면 세션 없이 코드 입력 화면으로 (%o)', async (member) => {
      auth.findMember.mockResolvedValue(member);
      tokens.signInviteTicket.mockResolvedValue('ticket');
      await call(jar);
      expect(tokens.signInviteTicket).toHaveBeenCalledWith('GOOGLE', 'g1');
      expect(cookies.setInvite).toHaveBeenCalledWith(res, 'ticket');
      expect(tokens.issue).not.toHaveBeenCalled();
      expect(res.redirect).toHaveBeenCalledWith(`${WEB}/invite`);
    });

    it('승인된 단원이면 홈으로 보낸다', async () => {
      auth.findMember.mockResolvedValue({ id: 'm9', status: 'ACTIVE' });
      tokens.issue.mockResolvedValue({ accessToken: 'a', refreshToken: 'r' });
      await call(jar);
      expect(res.redirect).toHaveBeenCalledWith(`${WEB}/`);
    });

    it('탈단한 단원은 세션 없이 로그인 화면으로', async () => {
      auth.findMember.mockResolvedValue({ id: 'm9', status: 'LEFT' });
      await call(jar);
      expect(cookies.setTokens).not.toHaveBeenCalled();
      expect(res.redirect).toHaveBeenCalledWith(`${WEB}/login?error=left`);
    });

    it('구글 응답 실패는 JSON 오류 대신 로그인 화면으로', async () => {
      google.fetchProfile.mockRejectedValue(new Error('502'));
      await call(jar);
      expect(res.redirect).toHaveBeenCalledWith(`${WEB}/login?error=provider_failed`);
    });

    it('동의 화면에서 취소하면 cancelled', async () => {
      await call(jar, { error: 'access_denied' });
      expect(res.redirect).toHaveBeenCalledWith(`${WEB}/login?error=cancelled`);
    });
  });
});

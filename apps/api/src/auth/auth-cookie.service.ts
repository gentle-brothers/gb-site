import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Response } from 'express';
import {
  ACCESS_COOKIE,
  ACCESS_TTL_SEC,
  AUTH_COOKIE_PATH,
  INVITE_COOKIE,
  INVITE_TICKET_TTL_MS,
  OAUTH_LINK_COOKIE,
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_TTL_MS,
  REFRESH_COOKIE,
  REFRESH_TTL_MS,
} from './auth.constants.js';
import type { IssuedTokens } from './token.service.js';

@Injectable()
export class AuthCookieService {
  constructor(private readonly config: ConfigService) {}

  setTokens(res: Response, tokens: IssuedTokens) {
    res.cookie(ACCESS_COOKIE, tokens.accessToken, {
      ...this.base(),
      path: '/',
      maxAge: ACCESS_TTL_SEC * 1000,
    });
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
      ...this.base(),
      path: AUTH_COOKIE_PATH,
      maxAge: REFRESH_TTL_MS,
    });
  }

  clearTokens(res: Response) {
    res.clearCookie(ACCESS_COOKIE, { ...this.base(), path: '/' });
    res.clearCookie(REFRESH_COOKIE, { ...this.base(), path: AUTH_COOKIE_PATH });
  }

  setOAuthState(res: Response, state: string) {
    res.cookie(OAUTH_STATE_COOKIE, state, {
      ...this.base(),
      path: AUTH_COOKIE_PATH,
      maxAge: OAUTH_STATE_TTL_MS,
    });
  }

  clearOAuthState(res: Response) {
    res.clearCookie(OAUTH_STATE_COOKIE, { ...this.base(), path: AUTH_COOKIE_PATH });
    res.clearCookie(OAUTH_LINK_COOKIE, { ...this.base(), path: AUTH_COOKIE_PATH });
  }

  setOAuthLink(res: Response, token: string) {
    res.cookie(OAUTH_LINK_COOKIE, token, {
      ...this.base(),
      path: AUTH_COOKIE_PATH,
      maxAge: OAUTH_STATE_TTL_MS,
    });
  }

  setInvite(res: Response, ticket: string) {
    res.cookie(INVITE_COOKIE, ticket, { ...this.base(), path: AUTH_COOKIE_PATH, maxAge: INVITE_TICKET_TTL_MS });
  }

  clearInvite(res: Response) {
    res.clearCookie(INVITE_COOKIE, { ...this.base(), path: AUTH_COOKIE_PATH });
  }

  private base(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      // 운영(HTTPS)에서는 true. 로컬 http 개발에서만 COOKIE_SECURE=false로 끈다.
      secure: this.config.get<string>('COOKIE_SECURE') !== 'false',
    };
  }
}

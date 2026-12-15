import {
  BadGatewayException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { OAuthClient, OAuthProfile } from './oauth.types.js';

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

@Injectable()
export class GoogleService implements OAuthClient {
  constructor(private readonly config: ConfigService) {}

  buildAuthorizeUrl(state: string) {
    const { clientId, redirectUri } = this.settings();
    const url = new URL(AUTHORIZE_URL);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('state', state);
    // 이메일은 쓰지 않는다. 고유 번호(sub)와 이름만 받는다.
    url.searchParams.set('scope', 'openid profile');
    // 연결할 때 이미 로그인된 구글 계정으로 자동 진행되지 않고 계정을 고르게 한다.
    url.searchParams.set('prompt', 'select_account');
    return url.toString();
  }

  /** 인가 코드를 구글 프로필로 바꾼다. 구글 액세스 토큰은 저장하지 않고 바로 버린다. */
  async fetchProfile(code: string): Promise<OAuthProfile> {
    const { clientId, clientSecret, redirectUri } = this.settings();

    const tokenRes = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        code,
      }),
    });
    if (!tokenRes.ok) {
      // 응답 본문에는 코드나 토큰 관련 정보가 있을 수 있어 상태만 남긴다.
      throw new BadGatewayException(`구글 토큰 요청 실패 (${tokenRes.status})`);
    }
    const { access_token: accessToken } = (await tokenRes.json()) as {
      access_token?: string;
    };
    if (!accessToken) throw new BadGatewayException('구글 토큰 응답이 올바르지 않습니다');

    const meRes = await fetch(USERINFO_URL, {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    if (!meRes.ok) {
      throw new BadGatewayException(`구글 사용자 조회 실패 (${meRes.status})`);
    }
    const me = (await meRes.json()) as { sub?: string; name?: string };
    if (!me.sub) throw new BadGatewayException('구글 사용자 응답이 올바르지 않습니다');

    return { id: me.sub, nickname: me.name ?? null };
  }

  private settings() {
    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID');
    const clientSecret = this.config.get<string>('GOOGLE_CLIENT_SECRET');
    const redirectUri = this.config.get<string>('GOOGLE_REDIRECT_URI');
    if (!clientId || !clientSecret || !redirectUri) {
      throw new ServiceUnavailableException('구글 로그인이 설정되지 않았습니다');
    }
    return { clientId, clientSecret, redirectUri };
  }
}

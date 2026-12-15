import {
  BadGatewayException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const AUTHORIZE_URL = 'https://kauth.kakao.com/oauth/authorize';
const TOKEN_URL = 'https://kauth.kakao.com/oauth/token';
const USER_ME_URL = 'https://kapi.kakao.com/v2/user/me';

export interface KakaoProfile {
  /** 카카오 회원번호. AuthAccount.providerUserId로 쓴다. */
  id: string;
  nickname: string | null;
}

@Injectable()
export class KakaoService {
  constructor(private readonly config: ConfigService) {}

  buildAuthorizeUrl(state: string) {
    const { clientId, redirectUri } = this.settings();
    const url = new URL(AUTHORIZE_URL);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('state', state);
    return url.toString();
  }

  /** 인가 코드를 카카오 프로필로 바꾼다. 카카오 액세스 토큰은 저장하지 않고 바로 버린다. */
  async fetchProfile(code: string): Promise<KakaoProfile> {
    const { clientId, clientSecret, redirectUri } = this.settings();

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      redirect_uri: redirectUri,
      code,
    });
    if (clientSecret) body.set('client_secret', clientSecret);

    const tokenRes = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
    });
    if (!tokenRes.ok) {
      // 응답 본문에는 코드나 토큰 관련 정보가 있을 수 있어 상태만 남긴다.
      throw new BadGatewayException(`카카오 토큰 요청 실패 (${tokenRes.status})`);
    }
    const { access_token: accessToken } = (await tokenRes.json()) as {
      access_token?: string;
    };
    if (!accessToken) throw new BadGatewayException('카카오 토큰 응답이 올바르지 않습니다');

    const meRes = await fetch(USER_ME_URL, {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    if (!meRes.ok) {
      throw new BadGatewayException(`카카오 사용자 조회 실패 (${meRes.status})`);
    }
    const me = (await meRes.json()) as {
      id?: number | string;
      kakao_account?: { profile?: { nickname?: string } };
      properties?: { nickname?: string };
    };
    if (me.id === undefined) throw new BadGatewayException('카카오 사용자 응답이 올바르지 않습니다');

    return {
      id: String(me.id),
      nickname:
        me.kakao_account?.profile?.nickname ?? me.properties?.nickname ?? null,
    };
  }

  private settings() {
    const clientId = this.config.get<string>('KAKAO_CLIENT_ID');
    const redirectUri = this.config.get<string>('KAKAO_REDIRECT_URI');
    if (!clientId || !redirectUri) {
      throw new ServiceUnavailableException('카카오 로그인이 설정되지 않았습니다');
    }
    return {
      clientId,
      redirectUri,
      clientSecret: this.config.get<string>('KAKAO_CLIENT_SECRET'),
    };
  }
}

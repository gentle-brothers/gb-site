import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { KakaoService } from './kakao.service.js';

const config = (values: Record<string, string>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

const full = {
  KAKAO_CLIENT_ID: 'client',
  KAKAO_CLIENT_SECRET: 'secret',
  KAKAO_REDIRECT_URI: 'http://localhost:5173/api/v1/auth/kakao/callback',
};

describe('KakaoService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('인가 URL에 client_id, redirect_uri, state를 담는다', () => {
    const url = new URL(new KakaoService(config(full)).buildAuthorizeUrl('st'));
    expect(url.origin + url.pathname).toBe('https://kauth.kakao.com/oauth/authorize');
    expect(url.searchParams.get('client_id')).toBe('client');
    expect(url.searchParams.get('redirect_uri')).toBe(full.KAKAO_REDIRECT_URI);
    expect(url.searchParams.get('state')).toBe('st');
    expect(url.searchParams.get('response_type')).toBe('code');
  });

  it('설정이 없으면 503', () => {
    expect(() => new KakaoService(config({})).buildAuthorizeUrl('st')).toThrow(ServiceUnavailableException);
  });

  it('인가 코드를 프로필로 바꾼다 (id는 문자열로)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ access_token: 'kt' }))
      .mockResolvedValueOnce(
        Response.json({ id: 1234567890, kakao_account: { profile: { nickname: '홍길동' } } }),
      );
    vi.stubGlobal('fetch', fetchMock);
    await expect(new KakaoService(config(full)).fetchProfile('code')).resolves.toEqual({
      id: '1234567890',
      nickname: '홍길동',
    });
    const body = fetchMock.mock.calls[0][1].body as URLSearchParams;
    expect(body.get('code')).toBe('code');
    expect(body.get('client_secret')).toBe('secret');
    expect(fetchMock.mock.calls[1][1].headers.authorization).toBe('Bearer kt');
  });

  it('토큰 요청이 실패하면 502이고 응답 본문을 메시지에 넣지 않는다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('secret-detail', { status: 400 })));
    const error = await new KakaoService(config(full)).fetchProfile('bad').catch((e: Error) => e);
    expect((error as Error).message).toContain('400');
    expect((error as Error).message).not.toContain('secret-detail');
  });
});

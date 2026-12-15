import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { GoogleService } from './google.service.js';

const config = (values: Record<string, string>) =>
  ({ get: (key: string) => values[key] }) as unknown as ConfigService;

const full = {
  GOOGLE_CLIENT_ID: 'client',
  GOOGLE_CLIENT_SECRET: 'secret',
  GOOGLE_REDIRECT_URI: 'http://localhost:5173/api/v1/auth/google/callback',
};

describe('GoogleService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('인가 URL에 최소 범위(openid profile)와 계정 선택을 담는다', () => {
    const url = new URL(new GoogleService(config(full)).buildAuthorizeUrl('st'));
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('client_id')).toBe('client');
    expect(url.searchParams.get('redirect_uri')).toBe(full.GOOGLE_REDIRECT_URI);
    expect(url.searchParams.get('state')).toBe('st');
    expect(url.searchParams.get('scope')).toBe('openid profile');
    expect(url.searchParams.get('prompt')).toBe('select_account');
  });

  it('설정이 하나라도 없으면 503', () => {
    expect(() => new GoogleService(config({})).buildAuthorizeUrl('st')).toThrow(ServiceUnavailableException);
    expect(() =>
      new GoogleService(config({ ...full, GOOGLE_CLIENT_SECRET: '' })).buildAuthorizeUrl('st'),
    ).toThrow(ServiceUnavailableException);
  });

  it('인가 코드를 프로필(sub, name)로 바꾼다', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ access_token: 'gt', id_token: 'ignored' }))
      .mockResolvedValueOnce(Response.json({ sub: '1098765', name: 'Kim' }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(new GoogleService(config(full)).fetchProfile('code')).resolves.toEqual({
      id: '1098765',
      nickname: 'Kim',
    });
    const body = fetchMock.mock.calls[0][1].body as URLSearchParams;
    expect(body.get('code')).toBe('code');
    expect(body.get('client_secret')).toBe('secret');
    expect(fetchMock.mock.calls[1][1].headers.authorization).toBe('Bearer gt');
  });

  it('토큰 요청이 실패하면 502이고 응답 본문을 메시지에 넣지 않는다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('secret-detail', { status: 400 })));
    const error = await new GoogleService(config(full)).fetchProfile('bad').catch((e: Error) => e);
    expect((error as Error).message).toContain('400');
    expect((error as Error).message).not.toContain('secret-detail');
  });
});

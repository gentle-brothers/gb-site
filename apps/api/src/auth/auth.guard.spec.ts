import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AuthGuard } from './auth.guard.js';
import { ACCESS_COOKIE } from './auth.constants.js';

describe('AuthGuard', () => {
  const secret = 'test-secret-test-secret-test-secret';
  const jwt = new JwtService({ secret });
  const reflector = { getAllAndOverride: vi.fn() };
  const guard = new AuthGuard(reflector as unknown as Reflector, jwt);

  const ctx = (request: object) =>
    ({
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => request }),
    }) as unknown as ExecutionContext;

  beforeEach(() => reflector.getAllAndOverride.mockReturnValue(false));

  it('@Public()이면 쿠키 없이 통과한다', async () => {
    reflector.getAllAndOverride.mockReturnValue(true);
    await expect(guard.canActivate(ctx({}))).resolves.toBe(true);
  });

  it('쿠키가 없으면 401', async () => {
    await expect(guard.canActivate(ctx({ cookies: {} }))).rejects.toThrow('Unauthorized');
  });

  it('위조되거나 만료된 토큰은 401', async () => {
    const forged = await new JwtService({ secret: 'other-other-other-other-other-1' }).signAsync({ sub: 'm1' });
    await expect(guard.canActivate(ctx({ cookies: { [ACCESS_COOKIE]: forged } }))).rejects.toThrow('Unauthorized');
    const expired = await jwt.signAsync({ sub: 'm1' }, { expiresIn: -10 });
    await expect(guard.canActivate(ctx({ cookies: { [ACCESS_COOKIE]: expired } }))).rejects.toThrow('Unauthorized');
  });

  it('유효한 토큰이면 request.user를 채운다', async () => {
    const token = await jwt.signAsync({ sub: 'm1', role: 'STAFF' });
    const request: { cookies: Record<string, string>; user?: unknown } = {
      cookies: { [ACCESS_COOKIE]: token },
    };
    await expect(guard.canActivate(ctx(request))).resolves.toBe(true);
    expect(request.user).toEqual({ id: 'm1', role: 'STAFF' });
  });
});

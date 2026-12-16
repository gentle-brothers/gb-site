import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../common/public.decorator.js';
import { ROLES_KEY } from '../common/roles.decorator.js';
import { RolesGuard } from './roles.guard.js';

describe('RolesGuard', () => {
  const reflector = { getAllAndOverride: vi.fn() };
  const guard = new RolesGuard(reflector as unknown as Reflector);

  const marks = (values: Record<string, unknown>) =>
    reflector.getAllAndOverride.mockImplementation((key: string) => values[key]);
  const run = (user?: { role: string }) =>
    guard.canActivate({
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    } as unknown as ExecutionContext);

  beforeEach(() => marks({}));

  it('@Roles()가 없으면 로그인만으로 통과한다', () => {
    expect(run({ role: 'MEMBER' })).toBe(true);
  });

  it('@Public()이면 검사하지 않는다', () => {
    marks({ [IS_PUBLIC_KEY]: true, [ROLES_KEY]: 'ADMIN' });
    expect(run()).toBe(true);
  });

  it('권한이 모자라면 403 ROLE_REQUIRED', () => {
    marks({ [ROLES_KEY]: 'STAFF' });
    expect(() => run({ role: 'MEMBER' })).toThrow(
      expect.objectContaining({
        status: 403,
        response: expect.objectContaining({ code: 'ROLE_REQUIRED' }),
      }),
    );
  });

  it('높은 권한은 낮은 권한 기능을 쓸 수 있다', () => {
    marks({ [ROLES_KEY]: 'STAFF' });
    expect(run({ role: 'STAFF' })).toBe(true);
    expect(run({ role: 'ADMIN' })).toBe(true);
    marks({ [ROLES_KEY]: 'ADMIN' });
    expect(() => run({ role: 'STAFF' })).toThrow();
  });

  it('로그인 정보가 없으면 401', () => {
    marks({ [ROLES_KEY]: 'STAFF' });
    expect(() => run()).toThrow(expect.objectContaining({ status: 401 }));
  });
});

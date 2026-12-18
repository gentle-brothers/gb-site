import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ALLOW_NEW_MEMBER_KEY, ALLOW_BEFORE_INFO_KEY } from '../common/member-access.decorator.js';
import { IS_PUBLIC_KEY } from '../common/public.decorator.js';
import { AuthController } from './auth.controller.js';
import { MemberAccessGuard } from './member-access.guard.js';

type State = { id: string; role: string; status: string; memberType: string; privacyConsentedAt: Date | null };

describe('MemberAccessGuard', () => {
  const members = { findAccessState: vi.fn() };
  const reflector = { getAllAndOverride: vi.fn() };
  const guard = new MemberAccessGuard(
    reflector as unknown as Reflector,
    members as never,
  );

  /** 엔드포인트에 붙은 데코레이터를 흉내 낸다. */
  const marks = (set: string[]) =>
    reflector.getAllAndOverride.mockImplementation((key: string) => set.includes(key));

  const run = async (state: State | null, request: { user?: object } = { user: { id: 'm1', role: 'MEMBER' } }) => {
    members.findAccessState.mockResolvedValue(state);
    const ctx = {
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { result: guard.canActivate(ctx), request };
  };
  const member = (over: Partial<State> = {}): State => ({
    id: 'm1',
    role: 'MEMBER',
    status: 'ACTIVE',
    memberType: 'REGULAR',
    privacyConsentedAt: new Date(),
    ...over,
  });
  const forbidden = async (state: State, code: string) => {
    const { result } = await run(state);
    await expect(result).rejects.toMatchObject({
      status: 403,
      response: expect.objectContaining({ code }),
    });
  };

  beforeEach(() => {
    members.findAccessState.mockReset();
    marks([]);
  });

  it('@Public()이면 DB를 보지 않고 통과한다', async () => {
    marks([IS_PUBLIC_KEY]);
    const { result } = await run(null, {});
    await expect(result).resolves.toBe(true);
    expect(members.findAccessState).not.toHaveBeenCalled();
  });

  it('로그인 정보가 없거나 단원이 없으면 401', async () => {
    const noUser = await run(member(), {});
    await expect(noUser.result).rejects.toMatchObject({ status: 401 });
    const gone = await run(null);
    await expect(gone.result).rejects.toMatchObject({ status: 401 });
  });

  it('request.user를 DB의 최신 권한, 상태, 신분으로 채운다', async () => {
    const { result, request } = await run(member({ role: 'STAFF', memberType: 'REGULAR' }));
    await expect(result).resolves.toBe(true);
    expect(request.user).toEqual({ id: 'm1', role: 'STAFF', status: 'ACTIVE', memberType: 'REGULAR' });
  });

  describe('탈단(LEFT)', () => {
    it('모든 엔드포인트에서 거절한다', async () => {
      await forbidden(member({ status: 'LEFT' }), 'MEMBER_LEFT');
    });
    it('@AllowBeforeInfo()이어도 거절한다', async () => {
      marks([ALLOW_BEFORE_INFO_KEY, ALLOW_NEW_MEMBER_KEY]);
      await forbidden(member({ status: 'LEFT' }), 'MEMBER_LEFT');
    });
  });

  describe('남은 정보 작성 전', () => {
    const incomplete = member({ privacyConsentedAt: null });
    it('기본은 막는다', async () => {
      await forbidden(incomplete, 'INFO_REQUIRED');
    });
    it('@AllowNewMember()만으로는 열리지 않는다', async () => {
      marks([ALLOW_NEW_MEMBER_KEY]);
      await forbidden(incomplete, 'INFO_REQUIRED');
    });
    it('@AllowBeforeInfo()면 통과한다', async () => {
      marks([ALLOW_BEFORE_INFO_KEY]);
      const { result } = await run(incomplete);
      await expect(result).resolves.toBe(true);
    });
  });

  describe('신입(NEW)', () => {
    const rookie = member({ memberType: 'NEW' });
    it('허용 표시가 없는 엔드포인트는 기본으로 막는다', async () => {
      await forbidden(rookie, 'MEMBER_NOT_REGULAR');
    });
    it('@AllowNewMember()인 엔드포인트는 통과한다', async () => {
      marks([ALLOW_NEW_MEMBER_KEY]);
      const { result } = await run(rookie);
      await expect(result).resolves.toBe(true);
    });
    it('휴단 중인 신입도 같은 규칙을 따른다', async () => {
      await forbidden(member({ memberType: 'NEW', status: 'ON_LEAVE' }), 'MEMBER_NOT_REGULAR');
    });
    it('운영진과 관리자는 신분과 관계없이 쓴다', async () => {
      for (const role of ['STAFF', 'ADMIN']) {
        const { result } = await run(member({ memberType: 'NEW', role }));
        await expect(result).resolves.toBe(true);
      }
    });
  });

  it('정단원(ACTIVE, ON_LEAVE)은 표시 없이도 통과한다', async () => {
    for (const status of ['ACTIVE', 'ON_LEAVE']) {
      const { result } = await run(member({ status }));
      await expect(result).resolves.toBe(true);
    }
  });
});

describe('남은 정보 작성 전에도, 신입도 써야 하는 컨트롤러 표시', () => {
  it('AuthController에 @AllowBeforeInfo()와 @AllowNewMember()가 붙어 있다', () => {
    expect(Reflect.getMetadata(ALLOW_BEFORE_INFO_KEY, AuthController)).toBe(true);
    expect(Reflect.getMetadata(ALLOW_NEW_MEMBER_KEY, AuthController)).toBe(true);
  });
});

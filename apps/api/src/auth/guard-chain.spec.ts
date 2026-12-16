import { Controller, Get, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@gentle-brothers/shared';
import { AllowNewMember } from '../common/member-access.decorator.js';
import { AllowPartLeader, PartScope } from '../common/part-leader.decorator.js';
import { Public } from '../common/public.decorator.js';
import { Roles } from '../common/roles.decorator.js';
import { ACCESS_COOKIE } from './auth.constants.js';
import { AuthGuard } from './auth.guard.js';
import { MemberAccessGuard } from './member-access.guard.js';
import { PartScopeGuard } from './part-scope.guard.js';
import { RolesGuard } from './roles.guard.js';

const CELLO = '0198f3a2-7b1c-7000-8000-000000000004';
const FLUTE = '0198f3a2-7b1c-7000-8000-000000000006';

/** 실제 데코레이터를 붙인 가짜 컨트롤러. 가드 4개를 운영과 같은 순서로 통과시켜 본다. */
@Controller()
class SampleController {
  @Public()
  @Get('open')
  open() {}

  /** 로그인만 하면 됨 (기본). 신입은 막힘 */
  @Get('members-only')
  membersOnly() {}

  /** 신입도 허용 (일정 같은 것) */
  @AllowNewMember()
  @Get('schedule')
  schedule() {}

  /** 운영진 전용 (회장단) */
  @Roles(Role.STAFF)
  @Get('staff')
  staff() {}

  /** 시스템 관리자 전용 (권한 관리 등) */
  @Roles(Role.ADMIN)
  @Get('admin')
  admin() {}

  /** 파트장도 쓰되 자기 파트만 (임시 출석 승인 등) */
  @Roles(Role.STAFF)
  @AllowPartLeader()
  @PartScope({ in: 'params', key: 'partId' })
  @Get('parts/:partId/requests')
  partRequests() {}

  /** 관리자 전용에는 AllowPartLeader가 있어도 파트장이 못 들어감 */
  @Roles(Role.ADMIN)
  @AllowPartLeader()
  @Get('admin-leader')
  adminLeader() {}
}

type Access = {
  id: string;
  role: string;
  status: string;
  memberType: string;
  partId: string | null;
  isPartLeader: boolean;
};

describe('가드 체인 (로그인 → 상태와 신분 → 권한 → 파트장 범위)', () => {
  const secret = 'test-secret-test-secret-test-secret';
  const jwt = new JwtService({ secret });
  const reflector = new Reflector();
  const members = { findAccessState: vi.fn() };
  const guards = [
    new AuthGuard(reflector, jwt),
    new MemberAccessGuard(reflector, members as never),
    new RolesGuard(reflector),
    new PartScopeGuard(reflector),
  ];

  const who = (over: Partial<Access> = {}): Access => ({
    id: 'm1',
    role: 'MEMBER',
    status: 'ACTIVE',
    memberType: 'REGULAR',
    partId: CELLO,
    isPartLeader: false,
    ...over,
  });

  /** 해당 엔드포인트를 호출한 결과. 통과하면 200, 막히면 그 상태 코드와 code. */
  const call = async (
    handler: keyof SampleController,
    access: Access | null,
    params: Record<string, string> = {},
    login = true,
  ) => {
    const token = await jwt.signAsync({ sub: 'm1', role: access?.role ?? 'MEMBER' });
    members.findAccessState.mockResolvedValue(access);
    const request = { cookies: login ? { [ACCESS_COOKIE]: token } : {}, params, query: {}, body: {} };
    const ctx = {
      getHandler: () => SampleController.prototype[handler],
      getClass: () => SampleController,
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    try {
      for (const guard of guards) await guard.canActivate(ctx);
      return { status: 200, code: undefined };
    } catch (e) {
      const error = e as { status: number; response?: { code?: string } };
      return { status: error.status, code: error.response?.code };
    }
  };

  beforeEach(() => members.findAccessState.mockReset());

  describe('로그인', () => {
    it('로그인하지 않으면 401, @Public()은 통과', async () => {
      expect((await call('staff', who({ role: 'ADMIN' }), {}, false)).status).toBe(401);
      expect((await call('membersOnly', who(), {}, false)).status).toBe(401);
      expect((await call('open', null, {}, false)).status).toBe(200);
    });

    it('탈단 단원은 토큰이 남아 있어도 403 MEMBER_LEFT', async () => {
      expect(await call('membersOnly', who({ status: 'LEFT' }))).toEqual({ status: 403, code: 'MEMBER_LEFT' });
    });

    it('승인 대기 단원은 403 MEMBER_NOT_ACTIVE', async () => {
      expect(await call('membersOnly', who({ status: 'PENDING' }))).toEqual({
        status: 403,
        code: 'MEMBER_NOT_ACTIVE',
      });
    });
  });

  describe('권한 (단원 < 운영진 < 관리자)', () => {
    it('단원이 운영진 API를 부르면 403', async () => {
      expect(await call('staff', who())).toEqual({ status: 403, code: 'ROLE_REQUIRED' });
    });

    it('운영진은 운영진 API를 쓰지만 관리자 전용은 403', async () => {
      expect((await call('staff', who({ role: 'STAFF' }))).status).toBe(200);
      expect(await call('admin', who({ role: 'STAFF' }))).toEqual({ status: 403, code: 'ROLE_REQUIRED' });
    });

    it('관리자는 모든 API를 쓴다', async () => {
      for (const handler of ['membersOnly', 'schedule', 'staff', 'admin'] as const) {
        expect((await call(handler, who({ role: 'ADMIN' }))).status).toBe(200);
      }
      expect((await call('partRequests', who({ role: 'ADMIN' }), { partId: FLUTE })).status).toBe(200);
    });

    it('운영진은 신분이 신입이어도 제한이 없다', async () => {
      expect((await call('staff', who({ role: 'STAFF', memberType: 'NEW' }))).status).toBe(200);
    });
  });

  describe('신입', () => {
    it('허용 표시가 있는 엔드포인트(일정)만 쓰고 나머지는 403 MEMBER_NOT_REGULAR', async () => {
      expect((await call('schedule', who({ memberType: 'NEW' }))).status).toBe(200);
      expect(await call('membersOnly', who({ memberType: 'NEW' }))).toEqual({
        status: 403,
        code: 'MEMBER_NOT_REGULAR',
      });
    });

    it('신입은 운영진 API도 못 쓴다', async () => {
      expect((await call('staff', who({ memberType: 'NEW' }))).status).toBe(403);
    });
  });

  describe('파트장', () => {
    const leader = (over: Partial<Access> = {}) => who({ isPartLeader: true, ...over });

    it('자기 파트의 데이터는 쓴다', async () => {
      expect((await call('partRequests', leader(), { partId: CELLO })).status).toBe(200);
    });

    it('다른 파트의 데이터를 요청하면 403 PART_SCOPE_FORBIDDEN', async () => {
      expect(await call('partRequests', leader(), { partId: FLUTE })).toEqual({
        status: 403,
        code: 'PART_SCOPE_FORBIDDEN',
      });
    });

    it('운영진은 모든 파트를 본다', async () => {
      expect((await call('partRequests', who({ role: 'STAFF' }), { partId: FLUTE })).status).toBe(200);
    });

    it('파트장이 아닌 단원은 자기 파트여도 403 ROLE_REQUIRED', async () => {
      expect(await call('partRequests', who(), { partId: CELLO })).toEqual({ status: 403, code: 'ROLE_REQUIRED' });
    });

    it('파트장이어도 운영진 전용(@AllowPartLeader 없음)은 403', async () => {
      expect(await call('staff', leader())).toEqual({ status: 403, code: 'ROLE_REQUIRED' });
    });

    it('관리자 전용은 @AllowPartLeader가 있어도 열리지 않는다', async () => {
      expect((await call('adminLeader', leader())).status).toBe(403);
    });

    it('휴단 중인 파트장은 파트장 권한을 쓰지 못한다', async () => {
      expect((await call('partRequests', leader({ status: 'ON_LEAVE' }), { partId: CELLO })).status).toBe(403);
    });

    it('파트 id가 요청에 없으면 범위를 확인할 수 없으므로 거절한다', async () => {
      expect((await call('partRequests', leader(), {})).status).toBe(403);
    });

    it('신입 파트장은 신입 제한이 먼저 막는다', async () => {
      expect((await call('partRequests', leader({ memberType: 'NEW' }), { partId: CELLO })).code).toBe(
        'MEMBER_NOT_REGULAR',
      );
    });
  });
});

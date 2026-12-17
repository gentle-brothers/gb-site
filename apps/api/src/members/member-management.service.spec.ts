import { ConflictException, NotFoundException } from '@nestjs/common';
import { ROLES_KEY } from '../common/roles.decorator.js';
import {
  ApiErrorCode,
  changeMemberStatusSchema,
  memberListQuerySchema,
  updateMemberSchema,
} from '@gentle-brothers/shared';
import { MemberManagementService } from './member-management.service.js';
import { MembersController } from './members.controller.js';

const ID = '0198f3a2-7b1c-7000-8000-0000000000a1';
const ACTOR = '0198f3a2-7b1c-7000-8000-0000000000c1';
const CELLO = '0198f3a2-7b1c-7000-8000-000000000001';
const ACCOUNT = '0198f3a2-7b1c-7000-8000-0000000000b1';

const codeOf = (error: unknown) =>
  ((error as ConflictException).getResponse() as { code: string }).code;

const row = (name: string, sortOrder: number | null, over = {}) => ({
  id: name,
  name,
  partId: CELLO,
  memberType: 'REGULAR',
  position: 'TUTTI',
  isPartLeader: false,
  status: 'ACTIVE',
  joinedYear: 2023,
  joinedMonth: 3,
  part: sortOrder === null ? null : { name: '첼로', sortOrder },
  _count: { authAccounts: 1 },
  ...over,
});

describe('MemberManagementService', () => {
  const member = { findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn(), groupBy: vi.fn() };
  const part = { findUnique: vi.fn() };
  const refreshToken = { updateMany: vi.fn() };
  const authAccount = { findFirst: vi.fn(), delete: vi.fn() };
  const authAccountUnlinkLog = { create: vi.fn() };
  const legacyAttendance = { deleteMany: vi.fn(), createMany: vi.fn() };
  const legacyYearScore = { deleteMany: vi.fn(), upsert: vi.fn() };
  const prisma = {
    member,
    part,
    refreshToken,
    authAccount,
    authAccountUnlinkLog,
    legacyAttendance,
    legacyYearScore,
    memberStateLog: { create: vi.fn() },
    $transaction: vi.fn(),
  };
  const cipher = { encrypt: vi.fn((v: string) => `enc(${v})`), decrypt: vi.fn(() => '01012345678') };
  const service = new MemberManagementService(prisma as never, cipher as never);

  beforeEach(() => {
    vi.resetAllMocks();
    cipher.encrypt.mockImplementation((v: string) => `enc(${v})`);
    cipher.decrypt.mockReturnValue('01012345678');
    prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(prisma));
    member.groupBy.mockResolvedValue([
      { status: 'ACTIVE', _count: { _all: 3 } },
      { status: 'LEFT', _count: { _all: 1 } },
    ]);
  });

  describe('목록', () => {
    it('기본은 활동과 휴단이고 탈단은 필터로만 본다', () => {
      expect(memberListQuerySchema.parse({}).status).toEqual(['ACTIVE', 'ON_LEAVE']);
      expect(memberListQuerySchema.parse({ status: 'LEFT,ACTIVE' }).status).toEqual(['LEFT', 'ACTIVE']);
      expect(memberListQuerySchema.safeParse({ status: 'WHAT' }).success).toBe(false);
    });

    it('초성, 혼합, 입력 중 글자로 이름을 찾고 병합된 신청용 단원은 제외한다', async () => {
      member.findMany.mockResolvedValue([row('홍길동', 0), row('김서연', 0), row('한소율', 1)]);
      const byChosung = await service.list(memberListQuerySchema.parse({ q: 'ㅎㄱㄷ' }));
      expect(byChosung.items.map((i) => i.name)).toEqual(['홍길동']);
      const mixed = await service.list(memberListQuerySchema.parse({ q: '홍ㄱ' }));
      expect(mixed.items.map((i) => i.name)).toEqual(['홍길동']);
      const typing = await service.list(memberListQuerySchema.parse({ q: '김서' }));
      expect(typing.items.map((i) => i.name)).toEqual(['김서연']);
      expect(member.findMany.mock.calls[0]![0].where.mergedIntoId).toBeNull();
    });

    it('파트 순서, 이름 순으로 정렬하고 로그인 수단이 없으면 표시한다', async () => {
      member.findMany.mockResolvedValue([
        row('한소율', 1),
        row('홍길동', 0, { _count: { authAccounts: 0 } }),
        row('김서연', 0),
      ]);
      const { items, counts } = await service.list(memberListQuerySchema.parse({}));
      expect(items.map((i) => i.name)).toEqual(['김서연', '홍길동', '한소율']);
      expect(items[1]!.noLogin).toBe(true);
      expect(counts).toEqual({ active: 3, onLeave: 0, pending: 0, left: 1 });
    });
  });

  describe('상세', () => {
    it('전화번호를 복호화하고 앱 권한과 과거 기록을 함께 준다', async () => {
      member.findFirst.mockResolvedValue({
        ...row('홍길동', 0),
        role: 'MEMBER',
        kakaoTalkId: 'gildong',
        phoneEncrypted: 'cipher',
        authAccounts: [{ id: ACCOUNT, provider: 'KAKAO', createdAt: new Date('2026-12-03T00:00:00Z') }],
        legacyAttendances: [{ date: new Date('2024-03-09T00:00:00Z') }],
        legacyYearScores: [{ year: 2024, score: '14.0' }],
      });
      const d = await service.detail(ID);
      expect(d.phone).toBe('01012345678');
      expect(d.role).toBe('MEMBER');
      expect(d.legacyDates).toEqual(['2024-03-09']);
      expect(d.yearScores).toEqual([{ year: 2024, score: 14 }]);
    });

    it('없는 단원이면 404', async () => {
      member.findFirst.mockResolvedValue(null);
      await expect(service.detail(ID)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('수정', () => {
    const current = { partId: CELLO, isPartLeader: false, status: 'ACTIVE' };

    it('앱 권한과 상태는 수정 요청으로 바꿀 수 없다', () => {
      expect(updateMemberSchema.safeParse({ role: 'ADMIN' }).success).toBe(false);
      expect(updateMemberSchema.safeParse({ status: 'LEFT' }).success).toBe(false);
    });

    it('입단 연도와 월은 함께 보내야 하고 미래는 안 된다', () => {
      expect(updateMemberSchema.safeParse({ joinedYear: 2023 }).success).toBe(false);
      expect(updateMemberSchema.safeParse({ joinedYear: 2999, joinedMonth: 1 }).success).toBe(false);
      expect(updateMemberSchema.safeParse({ joinedYear: 2023, joinedMonth: 3 }).success).toBe(true);
    });

    it('전화번호는 암호화해서 저장하고 빈 값이면 지운다', async () => {
      member.findFirst.mockResolvedValueOnce(current);
      member.findFirst.mockResolvedValue(null);
      const parsed = updateMemberSchema.parse({ phone: '010-1234-5678', kakaoTalkId: '' });
      await service.update(ID, ACTOR, parsed).catch(() => undefined);
      const data = member.update.mock.calls[0]![0].data;
      expect(data.phoneEncrypted).toBe('enc(01012345678)');
      expect(data.kakaoTalkId).toBeNull();
    });

    it('같은 파트에 파트장이 있으면 409', async () => {
      member.findFirst.mockResolvedValueOnce(current).mockResolvedValueOnce({ name: '한소율' });
      const err = await service.update(ID, ACTOR, updateMemberSchema.parse({ isPartLeader: true })).catch((e) => e);
      expect(codeOf(err)).toBe(ApiErrorCode.PART_LEADER_TAKEN);
      expect(member.update).not.toHaveBeenCalled();
    });

    it('과거 출석 날짜와 연도별 점수는 보낸 목록으로 바꾼다', async () => {
      member.findFirst.mockResolvedValueOnce(current).mockResolvedValue(null);
      const parsed = updateMemberSchema.parse({
        attendanceDates: ['2024-03-09'],
        yearScores: [{ year: 2024, score: 14 }],
      });
      await service.update(ID, ACTOR, parsed).catch(() => undefined);
      expect(legacyAttendance.deleteMany).toHaveBeenCalled();
      expect(legacyAttendance.createMany.mock.calls[0]![0].data).toHaveLength(1);
      expect(legacyYearScore.upsert.mock.calls[0]![0].update.score).toBe('14.0');
    });
  });

  describe('상태', () => {
    it('탈단으로 바꾸면 세션을 모두 폐기하고 기록은 지우지 않는다', async () => {
      member.findFirst.mockResolvedValueOnce({ status: 'ACTIVE' }).mockResolvedValue(null);
      await service.changeStatus(ID, 'actor', { status: 'LEFT' }).catch(() => undefined);
      expect(member.update).toHaveBeenCalledWith({ where: { id: ID }, data: { status: 'LEFT' } });
      expect(refreshToken.updateMany.mock.calls[0]![0].where).toEqual({ memberId: ID, revokedAt: null });
    });

    it('휴단으로 바꿀 때는 세션을 끊지 않는다', async () => {
      member.findFirst.mockResolvedValueOnce({ status: 'ACTIVE' }).mockResolvedValue(null);
      await service.changeStatus(ID, 'actor', { status: 'ON_LEAVE' }).catch(() => undefined);
      expect(refreshToken.updateMany).not.toHaveBeenCalled();
    });

    it('승인 대기 단원은 여기서 바꿀 수 없고, 승인 대기로는 바꾸는 값이 없다', async () => {
      member.findFirst.mockResolvedValue({ status: 'PENDING' });
      const err = await service.changeStatus(ID, 'actor', { status: 'ACTIVE' }).catch((e) => e);
      expect(codeOf(err)).toBe(ApiErrorCode.MEMBER_STATE_INVALID);
      expect(changeMemberStatusSchema.safeParse({ status: 'PENDING' }).success).toBe(false);
    });
  });

  describe('로그인 수단 해제', () => {
    it('해제하고 세션을 끊고 이력을 남긴다', async () => {
      authAccount.findFirst.mockResolvedValue({ id: ACCOUNT, provider: 'KAKAO' });
      member.findFirst.mockResolvedValue(null);
      await service.unlinkAccount(ID, ACCOUNT, ACTOR).catch(() => undefined);
      expect(authAccount.delete).toHaveBeenCalledWith({ where: { id: ACCOUNT } });
      expect(refreshToken.updateMany).toHaveBeenCalled();
      expect(authAccountUnlinkLog.create.mock.calls[0]![0].data).toEqual({
        memberId: ID,
        actorId: ACTOR,
        provider: 'KAKAO',
      });
    });

    it('다른 단원의 계정이면 404', async () => {
      authAccount.findFirst.mockResolvedValue(null);
      await expect(service.unlinkAccount(ID, ACCOUNT, ACTOR)).rejects.toBeInstanceOf(NotFoundException);
      expect(authAccount.delete).not.toHaveBeenCalled();
    });
  });

  it('컨트롤러는 운영진 이상만 쓴다', () => {
    expect(Reflect.getMetadata(ROLES_KEY, MembersController)).toBe('STAFF');
  });
});

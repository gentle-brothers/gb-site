import { BadRequestException, ConflictException } from '@nestjs/common';
import { ApiErrorCode, MemberApprovalAction, MemberStatus } from '@gentle-brothers/shared';
import { ApprovalsService } from './approvals.service.js';

const APPLICANT = '0198f3a2-7b1c-7000-8000-0000000000a1';
const TARGET = '0198f3a2-7b1c-7000-8000-0000000000b1';
const ACTOR = '0198f3a2-7b1c-7000-8000-0000000000c1';

const codeOf = (error: unknown) =>
  ((error as ConflictException).getResponse() as { code: string }).code;

describe('ApprovalsService', () => {
  const member = { findUnique: vi.fn(), findMany: vi.fn(), updateMany: vi.fn(), update: vi.fn() };
  const authAccount = {
    delete: vi.fn(),
    updateMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
  };
  const refreshToken = { updateMany: vi.fn() };
  const memberApprovalLog = { create: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn() };
  const pushSubscription = { findMany: vi.fn(), updateMany: vi.fn() };
  const prisma = {
    member,
    pushSubscription,
    authAccount,
    refreshToken,
    memberApprovalLog,
    memberStateLog: { create: vi.fn() },
    $transaction: vi.fn(),
  };
  const cipher = { decrypt: vi.fn((v: string) => v.replace('enc:', '')) };
  const activity = { hasRecordsSince: vi.fn() };
  const service = new ApprovalsService(prisma as never, cipher as never, activity as never);

  const waiting = (over: object = {}) => ({
    id: APPLICANT,
    status: MemberStatus.PENDING,
    appliedAt: new Date('2026-12-16T05:20:00Z'),
    rejectedAt: null,
    kakaoTalkId: 'gildong_k',
    phoneEncrypted: 'enc:01012345678',
    authAccounts: [{ provider: 'KAKAO', providerUserId: 'k-1' }],
    ...over,
  });
  const target = (over: object = {}) => ({
    id: TARGET,
    status: MemberStatus.ACTIVE,
    kakaoTalkId: null,
    phoneEncrypted: null,
    authAccounts: [],
    ...over,
  });

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(prisma));
    cipher.decrypt.mockImplementation((v: string) => v.replace('enc:', ''));
    member.updateMany.mockResolvedValue({ count: 1 });
    activity.hasRecordsSince.mockResolvedValue(false);
    memberApprovalLog.create.mockResolvedValue({ id: 'log' });
    pushSubscription.findMany.mockResolvedValue([{ id: 's1' }]);
  });

  describe('approve', () => {
    it('대기 신청을 새 신입으로 승인하고 이력을 남긴다', async () => {
      member.findUnique.mockResolvedValue({ id: APPLICANT });
      await service.approve(APPLICANT, ACTOR, 2024);
      expect(member.updateMany).toHaveBeenCalledWith({
        where: expect.objectContaining({ id: APPLICANT, status: 'PENDING', rejectedAt: null }),
        data: { status: 'ACTIVE', memberType: 'NEW', joinedYear: 2024 },
      });
      expect(memberApprovalLog.create).toHaveBeenCalledWith({
        data: { memberId: APPLICANT, action: 'APPROVE', actorId: ACTOR },
      });
    });

    it('입단년도를 생략하면 올해로 채운다', async () => {
      member.findUnique.mockResolvedValue({ id: APPLICANT });
      await service.approve(APPLICANT, ACTOR);
      const { data } = member.updateMany.mock.calls[0]![0] as { data: { joinedYear: number } };
      expect(data.joinedYear).toBeGreaterThanOrEqual(2026);
    });

    it('이미 처리됐거나 동시에 처리돼 갱신된 행이 없으면 409고 이력을 남기지 않는다', async () => {
      member.findUnique.mockResolvedValue({ id: APPLICANT });
      member.updateMany.mockResolvedValue({ count: 0 });
      const error = await service.approve(APPLICANT, ACTOR).catch((e: unknown) => e);
      expect(codeOf(error)).toBe(ApiErrorCode.APPROVAL_INVALID_STATE);
      expect(memberApprovalLog.create).not.toHaveBeenCalled();
    });
  });

  describe('reject', () => {
    it('사유와 시각을 기록하고 상태는 대기(PENDING)로 둔다', async () => {
      member.findUnique.mockResolvedValue({ id: APPLICANT });
      await service.reject(APPLICANT, ACTOR, '명단에 없는 이름이에요');
      const { data } = member.updateMany.mock.calls[0]![0] as { data: Record<string, unknown> };
      expect(data).toMatchObject({ rejectReason: '명단에 없는 이름이에요' });
      expect(data.rejectedAt).toBeInstanceOf(Date);
      expect(data).not.toHaveProperty('status');
      expect(memberApprovalLog.create).toHaveBeenCalledWith({
        data: { memberId: APPLICANT, action: 'REJECT', actorId: ACTOR, reason: '명단에 없는 이름이에요' },
      });
    });
  });

  describe('merge', () => {
    const setup = (a = waiting(), t: object | null = target()) => {
      member.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
        Promise.resolve(where.id === APPLICANT ? (a ?? { id: APPLICANT }) : t),
      );
    };

    it('로그인 수단을 기존 단원으로 옮기고 신청용 단원을 LEFT로 바꾼 뒤 세션을 끊는다', async () => {
      setup();
      await service.merge(APPLICANT, ACTOR, TARGET, false);

      expect(member.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: 'LEFT', mergedIntoId: TARGET } }),
      );
      expect(authAccount.updateMany).toHaveBeenCalledWith({
        where: { memberId: APPLICANT },
        data: { memberId: TARGET },
      });
      expect(authAccount.delete).not.toHaveBeenCalled();
      expect(refreshToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { memberId: APPLICANT, revokedAt: null } }),
      );
      expect(memberApprovalLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          memberId: APPLICANT,
          action: 'MERGE',
          mergedIntoId: TARGET,
          movedAuthAccount: {
            accounts: [{ provider: 'KAKAO', providerUserId: 'k-1' }],
            filledKakaoTalkId: true,
            filledPhone: true,
            pushSubscriptionIds: ['s1'],
          },
        }),
      });
      expect(pushSubscription.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['s1'] } }, data: { memberId: TARGET } });
    });

    it('기존 단원에게 연락처가 없을 때만 신청서 값으로 채운다', async () => {
      setup(waiting(), target({ kakaoTalkId: 'old_k', phoneEncrypted: null }));
      await service.merge(APPLICANT, ACTOR, TARGET, false);
      expect(member.update).toHaveBeenCalledWith({
        where: { id: TARGET },
        data: { phoneEncrypted: 'enc:01012345678' },
      });
      const { data } = memberApprovalLog.create.mock.calls[0]![0] as {
        data: { movedAuthAccount: { filledKakaoTalkId: boolean; filledPhone: boolean } };
      };
      expect(data.movedAuthAccount).toMatchObject({ filledKakaoTalkId: false, filledPhone: true });
    });

    it('같은 종류의 로그인 수단이 있으면 409 AUTH_ACCOUNT_CONFLICT이고 아무것도 바꾸지 않는다', async () => {
      setup(waiting(), target({ authAccounts: [{ id: 't1', provider: 'KAKAO', providerUserId: 'k-old' }] }));
      const error = await service.merge(APPLICANT, ACTOR, TARGET, false).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ConflictException);
      expect(codeOf(error)).toBe(ApiErrorCode.AUTH_ACCOUNT_CONFLICT);
      expect(authAccount.updateMany).not.toHaveBeenCalled();
      expect(member.updateMany).not.toHaveBeenCalled();
      expect(memberApprovalLog.create).not.toHaveBeenCalled();
    });

    it('교체 병합이면 기존 연결을 해제하고 이력에 남긴다', async () => {
      setup(waiting(), target({ authAccounts: [{ id: 't1', provider: 'KAKAO', providerUserId: 'k-old' }] }));
      await service.merge(APPLICANT, ACTOR, TARGET, true);
      expect(authAccount.delete).toHaveBeenCalledWith({ where: { id: 't1' } });
      expect(memberApprovalLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          replacedAuthAccount: [{ provider: 'KAKAO', providerUserId: 'k-old' }],
        }),
      });
    });

    it('다른 종류의 로그인 수단이면 교체 없이 둘 다 연결된다', async () => {
      setup(waiting(), target({ authAccounts: [{ id: 't1', provider: 'GOOGLE', providerUserId: 'g-1' }] }));
      await service.merge(APPLICANT, ACTOR, TARGET, false);
      expect(authAccount.delete).not.toHaveBeenCalled();
      expect(authAccount.updateMany).toHaveBeenCalled();
    });

    it.each([
      ['없는 단원', null],
      ['탈단한 단원', target({ status: MemberStatus.LEFT })],
      ['승인 대기 단원', target({ status: MemberStatus.PENDING })],
    ])('%s과는 병합할 수 없다', async (_name, t) => {
      setup(waiting(), t);
      const error = await service.merge(APPLICANT, ACTOR, TARGET, false).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(BadRequestException);
      expect(codeOf(error)).toBe(ApiErrorCode.MERGE_TARGET_INVALID);
    });

    it('자기 자신과는 병합할 수 없다', async () => {
      setup(waiting(), waiting());
      member.findUnique.mockResolvedValue(waiting());
      await expect(service.merge(APPLICANT, ACTOR, APPLICANT, false)).rejects.toThrow(BadRequestException);
    });

    it('이미 반려됐거나 승인된 신청은 병합할 수 없다', async () => {
      for (const over of [{ rejectedAt: new Date() }, { status: MemberStatus.ACTIVE }]) {
        setup(waiting(over));
        const error = await service.merge(APPLICANT, ACTOR, TARGET, false).catch((e: unknown) => e);
        expect(codeOf(error)).toBe(ApiErrorCode.APPROVAL_INVALID_STATE);
      }
    });
  });

  describe('undo', () => {
    const log = (over: object) => ({
      action: MemberApprovalAction.APPROVE,
      createdAt: new Date('2026-12-16T06:00:00Z'),
      mergedIntoId: null,
      movedAuthAccount: null,
      replacedAuthAccount: null,
      ...over,
    });

    it('이력이 없거나 가장 최근이 되돌림이면 되돌릴 수 없다', async () => {
      for (const last of [null, log({ action: MemberApprovalAction.UNDO })]) {
        memberApprovalLog.findFirst.mockResolvedValue(last);
        const error = await service.undo(APPLICANT, ACTOR).catch((e: unknown) => e);
        expect(codeOf(error)).toBe(ApiErrorCode.APPROVAL_INVALID_STATE);
      }
    });

    it('승인을 되돌리면 대기로 돌아가고 입단년도를 비우며 이력을 남긴다', async () => {
      memberApprovalLog.findFirst.mockResolvedValue(log({}));
      member.findUnique.mockResolvedValue({ id: APPLICANT, status: MemberStatus.ACTIVE });
      await service.undo(APPLICANT, ACTOR);
      expect(member.update).toHaveBeenCalledWith({
        where: { id: APPLICANT },
        data: { status: 'PENDING', joinedYear: null },
      });
      expect(memberApprovalLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ action: 'UNDO', reason: 'APPROVE', actorId: ACTOR }),
      });
    });

    it('승인 뒤 기록이 있으면 409 APPROVAL_NOT_REVERTIBLE이고 상태를 바꾸지 않는다', async () => {
      memberApprovalLog.findFirst.mockResolvedValue(log({}));
      member.findUnique.mockResolvedValue({ id: APPLICANT, status: MemberStatus.ACTIVE });
      activity.hasRecordsSince.mockResolvedValue(true);
      const error = await service.undo(APPLICANT, ACTOR).catch((e: unknown) => e);
      expect(codeOf(error)).toBe(ApiErrorCode.APPROVAL_NOT_REVERTIBLE);
      expect(member.update).not.toHaveBeenCalled();
      expect(memberApprovalLog.create).not.toHaveBeenCalled();
    });

    it('승인 뒤 탈단 등으로 상태가 바뀌었으면 되돌릴 수 없다', async () => {
      memberApprovalLog.findFirst.mockResolvedValue(log({}));
      member.findUnique.mockResolvedValue({ id: APPLICANT, status: MemberStatus.LEFT });
      const error = await service.undo(APPLICANT, ACTOR).catch((e: unknown) => e);
      expect(codeOf(error)).toBe(ApiErrorCode.APPROVAL_INVALID_STATE);
    });

    it('반려를 되돌리면 사유를 지우고 대기로 돌아간다', async () => {
      memberApprovalLog.findFirst.mockResolvedValue(log({ action: MemberApprovalAction.REJECT }));
      member.findUnique.mockResolvedValue({
        id: APPLICANT,
        status: MemberStatus.PENDING,
        rejectedAt: new Date(),
      });
      await service.undo(APPLICANT, ACTOR);
      expect(member.update).toHaveBeenCalledWith({
        where: { id: APPLICANT },
        data: { rejectReason: null, rejectedAt: null },
      });
    });

    describe('병합', () => {
      const merged = (over: object = {}) =>
        log({
          action: MemberApprovalAction.MERGE,
          mergedIntoId: TARGET,
          movedAuthAccount: {
            accounts: [{ provider: 'KAKAO', providerUserId: 'k-1' }],
            filledKakaoTalkId: true,
            filledPhone: false,
          },
          ...over,
        });
      const leftApplicant = { id: APPLICANT, status: MemberStatus.LEFT, mergedIntoId: TARGET };

      beforeEach(() => {
        member.findUnique.mockResolvedValue(leftApplicant);
        authAccount.updateMany.mockResolvedValue({ count: 1 });
      });

      it('로그인 수단을 신청자에게 돌려놓고 채웠던 연락처를 비우며 기존 단원의 세션을 끊는다', async () => {
        memberApprovalLog.findFirst.mockResolvedValue(merged());
        await service.undo(APPLICANT, ACTOR);

        expect(authAccount.updateMany).toHaveBeenCalledWith({
          where: { provider: 'KAKAO', providerUserId: 'k-1', memberId: TARGET },
          data: { memberId: APPLICANT },
        });
        expect(member.update).toHaveBeenCalledWith({ where: { id: TARGET }, data: { kakaoTalkId: null } });
        expect(member.update).toHaveBeenCalledWith({
          where: { id: APPLICANT },
          data: { status: 'PENDING', mergedIntoId: null },
        });
        expect(refreshToken.updateMany).toHaveBeenCalledWith(
          expect.objectContaining({ where: { memberId: TARGET, revokedAt: null } }),
        );
        expect(memberApprovalLog.create).toHaveBeenCalledWith({
          data: expect.objectContaining({ action: 'UNDO', mergedIntoId: TARGET, reason: 'MERGE' }),
        });
      });

      it('교체 병합이었다면 해제했던 기존 연결을 되살린다', async () => {
        memberApprovalLog.findFirst.mockResolvedValue(
          merged({ replacedAuthAccount: [{ provider: 'KAKAO', providerUserId: 'k-old' }] }),
        );
        authAccount.findUnique.mockResolvedValue(null);
        await service.undo(APPLICANT, ACTOR);
        expect(authAccount.create).toHaveBeenCalledWith({
          data: { provider: 'KAKAO', providerUserId: 'k-old', memberId: TARGET },
        });
      });

      it('옮겼던 로그인 수단이 이미 바뀌었으면 되돌릴 수 없다', async () => {
        memberApprovalLog.findFirst.mockResolvedValue(merged());
        authAccount.updateMany.mockResolvedValue({ count: 0 });
        const error = await service.undo(APPLICANT, ACTOR).catch((e: unknown) => e);
        expect(codeOf(error)).toBe(ApiErrorCode.APPROVAL_INVALID_STATE);
      });

      it('해제했던 로그인 수단을 다른 곳에서 이미 쓰고 있으면 되돌릴 수 없다', async () => {
        memberApprovalLog.findFirst.mockResolvedValue(
          merged({ replacedAuthAccount: [{ provider: 'KAKAO', providerUserId: 'k-old' }] }),
        );
        authAccount.findUnique.mockResolvedValue({ id: 'x' });
        const error = await service.undo(APPLICANT, ACTOR).catch((e: unknown) => e);
        expect(codeOf(error)).toBe(ApiErrorCode.APPROVAL_INVALID_STATE);
        expect(authAccount.create).not.toHaveBeenCalled();
      });

      it('병합 뒤 기존 단원에게 기록이 생겼으면 409 APPROVAL_NOT_REVERTIBLE', async () => {
        memberApprovalLog.findFirst.mockResolvedValue(merged());
        activity.hasRecordsSince.mockResolvedValue(true);
        const error = await service.undo(APPLICANT, ACTOR).catch((e: unknown) => e);
        expect(codeOf(error)).toBe(ApiErrorCode.APPROVAL_NOT_REVERTIBLE);
        expect(activity.hasRecordsSince).toHaveBeenCalledWith(TARGET, expect.any(Date));
      });
    });
  });
});

describe('ApprovalsService.searchTargets', () => {
  const member = { findUnique: vi.fn(), findMany: vi.fn() };
  const service = new ApprovalsService({ member } as never, { decrypt: vi.fn() } as never, {} as never);
  const row = (name: string) => ({
    id: `id-${name}`,
    name,
    status: MemberStatus.ACTIVE,
    memberType: 'REGULAR',
    joinedYear: 2023,
    kakaoTalkId: null,
    phoneEncrypted: null,
    part: { name: '첼로' },
    authAccounts: [],
    _count: { legacyAttendances: 0 },
  });

  beforeEach(() => {
    vi.resetAllMocks();
    member.findUnique.mockResolvedValue({ id: APPLICANT, kakaoTalkId: null, phoneEncrypted: null });
    member.findMany.mockResolvedValue(['홍길동', '김서연', '박민수', '홍길순'].map(row));
  });

  it.each([
    ['ㅎㄱㄷ', ['홍길동']],
    ['ㅎㄱ', ['홍길동', '홍길순']],
    ['김', ['김서연']],
    ['홍기', ['홍길동', '홍길순']],
    ['ㅂㅁㅅ', ['박민수']],
    ['', ['홍길동', '김서연', '박민수', '홍길순']],
  ])('검색어 %s', async (q, expected) => {
    const found = await service.searchTargets(APPLICANT, q);
    expect(found.map((c) => c.name).sort()).toEqual([...expected].sort());
  });

  it('직접 검색은 DB에서 이름으로 거르지 않고 활동, 휴단 단원 전체에서 서버가 거른다', async () => {
    await service.searchTargets(APPLICANT, 'ㅎㄱ');
    const { where } = member.findMany.mock.calls[0]![0] as { where: Record<string, unknown> };
    expect(where).not.toHaveProperty('name');
    expect(where).toHaveProperty('status');
  });
});

import { BadRequestException, ConflictException } from '@nestjs/common';
import { ApiErrorCode } from '@gentle-brothers/shared';
import { MemberInviteService } from './member-invite.service.js';

const ACTOR = '0198f3a2-7b1c-7000-8000-0000000000c1';
const CELLO = '0198f3a2-7b1c-7000-8000-000000000001';
const FLUTE = '0198f3a2-7b1c-7000-8000-000000000002';

const codeOf = (error: unknown) =>
  ((error as BadRequestException).getResponse() as { code: string }).code;

describe('MemberInviteService', () => {
  const member = { findMany: vi.fn(), createMany: vi.fn() };
  const part = { findMany: vi.fn(), findUnique: vi.fn() };
  const prisma = { member, part, $executeRawUnsafe: vi.fn(), $transaction: vi.fn() };
  const invites = { issueWithin: vi.fn(), issueManyWithin: vi.fn() };
  const service = new MemberInviteService(prisma as never, invites as never);

  beforeEach(() => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(prisma));
    part.findMany.mockResolvedValue([{ id: CELLO }, { id: FLUTE }]);
    member.findMany.mockResolvedValue([]);
    invites.issueWithin.mockResolvedValue({ code: '111111', expiresAt: 'x' });
  });

  describe('invite', () => {
    const input = { name: '홍길동', partId: CELLO, memberType: 'NEW' as const, allowDuplicate: false };

    beforeEach(() => part.findUnique.mockResolvedValue({ id: CELLO }));

    it('잠금을 잡은 트랜잭션 안에서 단원을 만들고 코드를 발급한다', async () => {
      const result = await service.invite(ACTOR, input);
      expect(prisma.$executeRawUnsafe).toHaveBeenCalledTimes(1);
      const [created] = member.createMany.mock.calls[0]![0].data;
      expect(created).toMatchObject({ id: result.id, name: '홍길동', partId: CELLO, memberType: 'NEW', status: 'ACTIVE' });
      expect(created.joinedYear).toBeGreaterThanOrEqual(2026);
      expect(invites.issueWithin).toHaveBeenCalledWith(prisma, result.id, ACTOR);
      expect(result.invite).toMatchObject({ code: '111111' });
    });

    it('같은 이름과 파트의 단원이 있으면 409 MEMBER_DUPLICATE이고 저장하지 않는다', async () => {
      member.findMany.mockResolvedValue([
        { id: 'x', name: '홍길동', status: 'ACTIVE', joinedYear: 2020, joinedMonth: 3, part: { name: '첼로' } },
      ]);
      const error = await service.invite(ACTOR, input).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ConflictException);
      expect(codeOf(error)).toBe(ApiErrorCode.MEMBER_DUPLICATE);
      expect(member.createMany).not.toHaveBeenCalled();
    });

    it('allowDuplicate면 중복이어도 만든다', async () => {
      member.findMany.mockResolvedValue([{ id: 'x', name: '홍길동', status: 'ACTIVE', part: { name: '첼로' } }]);
      await service.invite(ACTOR, { ...input, allowDuplicate: true });
      expect(member.createMany).toHaveBeenCalled();
    });

    it('없는 파트는 400이다', async () => {
      part.findUnique.mockResolvedValue(null);
      const error = await service.invite(ACTOR, input).catch((e: unknown) => e);
      expect(codeOf(error)).toBe(ApiErrorCode.PART_NOT_AVAILABLE);
    });
  });

  describe('inviteBulk', () => {
    const rows = [
      { name: '김하늘', partId: CELLO },
      { name: '김하늘', partId: CELLO },
      { name: '', partId: CELLO },
      { name: '박서준', partId: 'nope' },
    ];

    beforeEach(() => part.findMany.mockResolvedValue([{ id: CELLO }]));

    it('미리보기는 줄마다 결과만 주고 저장하지 않으며 잠금도 잡지 않는다', async () => {
      const result = await service.inviteBulk(ACTOR, { rows, dryRun: true, memberType: 'NEW' });
      expect(result.rows.map((r) => r.status)).toEqual(['OK', 'DUPLICATE', 'ERROR', 'ERROR']);
      expect(member.createMany).not.toHaveBeenCalled();
      expect(prisma.$executeRawUnsafe).not.toHaveBeenCalled();
    });

    it('정상인 줄만 등록하고 코드를 붙여 준다', async () => {
      invites.issueManyWithin.mockResolvedValue([{ code: '111111', expiresAt: 'x' }]);
      const result = await service.inviteBulk(ACTOR, { rows, dryRun: false, memberType: 'NEW' });
      expect(prisma.$executeRawUnsafe).toHaveBeenCalledTimes(1);
      expect(member.createMany.mock.calls[0]![0].data).toHaveLength(1);
      expect(member.createMany.mock.calls[0]![0].data[0]).toMatchObject({ name: '김하늘', memberType: 'NEW' });
      expect(result.rows[0]!.invite).toMatchObject({ code: '111111' });
      expect(result.rows[1]!.invite).toBeUndefined();
    });

    it('이미 있는 단원은 건너뛰고(멱등) 전부 있으면 아무것도 저장하지 않는다', async () => {
      member.findMany.mockResolvedValue([{ name: ' 김하늘 ', partId: CELLO }]);
      const result = await service.inviteBulk(ACTOR, { rows: [rows[0]!], dryRun: false, memberType: 'NEW' });
      expect(result.rows[0]!.status).toBe('DUPLICATE');
      expect(member.createMany).not.toHaveBeenCalled();
    });

    it('이름이 같아도 파트가 다르면 다른 단원이다', async () => {
      part.findMany.mockResolvedValue([{ id: CELLO }, { id: FLUTE }]);
      invites.issueManyWithin.mockResolvedValue([{ code: '1', expiresAt: 'x' }, { code: '2', expiresAt: 'x' }]);
      const result = await service.inviteBulk(ACTOR, {
        rows: [{ name: '김하늘', partId: CELLO }, { name: '김하늘', partId: FLUTE }],
        dryRun: false,
        memberType: 'REGULAR',
      });
      expect(result.rows.map((r) => r.status)).toEqual(['OK', 'OK']);
    });
  });
});

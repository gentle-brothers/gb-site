import { ConfigService } from '@nestjs/config';
import { PhoneCipher } from '../common/phone-cipher.js';
import { InvitesService } from './invites.service.js';

const cipher = new PhoneCipher(new ConfigService({ PHONE_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64') }));
const staff = { id: 's1', role: 'STAFF' } as never;
const admin = { id: 'a1', role: 'ADMIN' } as never;

describe('InvitesService', () => {
  const member = { findUnique: vi.fn(), findMany: vi.fn() };
  const inviteCode = { updateMany: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), createMany: vi.fn() };
  const prisma = { member, inviteCode, $executeRawUnsafe: vi.fn(), $transaction: vi.fn() };
  const queue = { register: vi.fn(), schedule: vi.fn() };
  const service = new InvitesService(prisma as never, cipher, queue as never);
  const target = (over = {}) => member.findUnique.mockResolvedValue({ role: 'MEMBER', status: 'ACTIVE', mergedIntoId: null, ...over });

  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ now: new Date('2027-01-01T00:00:00Z') });
    prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(prisma));
    inviteCode.findMany.mockResolvedValue([]);
  });
  afterEach(() => vi.useRealTimers());

  it('6자리 코드를 24시간으로 발급하고, 이전 코드는 폐기하며, 원문은 저장하지 않는다', async () => {
    target();
    const invite = await service.issue(staff, 'm1');
    expect(invite.code).toMatch(/^\d{6}$/);
    expect(invite.expiresAt).toBe('2027-01-02T00:00:00.000Z');
    expect(inviteCode.updateMany.mock.calls[0]![0].where).toEqual({ memberId: { in: ['m1'] }, usedAt: null, revokedAt: null });
    const saved = inviteCode.createMany.mock.calls[0]![0].data[0];
    expect(Object.values(saved)).not.toContain(invite.code);
    expect(cipher.decrypt(saved.codeEncrypted)).toBe(invite.code);
    expect(saved.codeHash).toBe(cipher.digest(invite.code));
  });

  it('일괄 발급은 7일이고 코드가 겹치지 않으며, 운영진은 일반 단원에게만 한다', async () => {
    member.findMany.mockResolvedValue(Array.from({ length: 80 }, (_, i) => ({ id: `m${i}` })));
    await expect(service.issueMissing(staff)).resolves.toEqual({ issued: 80 });
    expect(member.findMany.mock.calls[0]![0].where).toMatchObject({ authAccounts: { none: {} }, role: 'MEMBER' });
    const data = inviteCode.createMany.mock.calls[0]![0].data as { codeHash: string; expiresAt: Date }[];
    expect(new Set(data.map((d) => d.codeHash)).size).toBe(80);
    expect(data[0]!.expiresAt.toISOString()).toBe('2027-01-08T00:00:00.000Z');
  });

  it('운영진, 관리자 단원의 코드는 관리자만 발급한다', async () => {
    target({ role: 'ADMIN' });
    await expect(service.issue(staff, 'm1')).rejects.toMatchObject({ status: 403 });
    expect(inviteCode.createMany).not.toHaveBeenCalled();
    await expect(service.issue(admin, 'm1')).resolves.toHaveProperty('code');
  });

  it('탈단, 승인 대기 단원은 초대하지 않는다', async () => {
    target({ status: 'LEFT' });
    await expect(service.issue(staff, 'm1')).rejects.toMatchObject({ status: 409 });
  });

  it('쓸 수 있는 코드는 사용, 폐기되지 않고 만료 전인 것만 찾는다', async () => {
    await service.findUsable('123456');
    expect(inviteCode.findFirst.mock.calls[0]![0].where).toEqual({
      codeHash: cipher.digest('123456'),
      usedAt: null,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      member: { status: { in: ['ACTIVE', 'ON_LEAVE'] } },
    });
  });

  describe('redeem', () => {
    const account = { provider: 'KAKAO' as const, providerUserId: 'k1' };
    const tx = {
      $executeRawUnsafe: vi.fn(),
      inviteAttempt: { count: vi.fn(), create: vi.fn(), deleteMany: vi.fn() },
      inviteCode: { findFirst: vi.fn(), update: vi.fn() },
      authAccount: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
      authAccountUnlinkLog: { create: vi.fn() },
      refreshToken: { updateMany: vi.fn() },
      member: { update: vi.fn(), findUniqueOrThrow: vi.fn() },
    };
    beforeEach(() => {
      prisma.$transaction.mockImplementation((fn: (t: unknown) => unknown) => fn(tx));
      tx.inviteAttempt.count.mockResolvedValue(0);
      tx.inviteCode.findFirst.mockResolvedValue({ id: 'i1', memberId: 'm1' });
      tx.authAccount.findUnique.mockResolvedValue(null);
      tx.member.findUniqueOrThrow.mockResolvedValue({ id: 'm1', role: 'MEMBER' });
    });

    it('코드가 맞으면 계정을 연결하고 코드를 사용 처리한다', async () => {
      await expect(service.redeem(account, '123456')).resolves.toEqual({ id: 'm1', role: 'MEMBER' });
      expect(tx.authAccount.create).toHaveBeenCalledWith({ data: { ...account, memberId: 'm1' } });
      expect(tx.inviteCode.update.mock.calls[0]![0].data).toEqual({ usedAt: new Date() });
    });

    it('틀리면 기록하고 남은 횟수를 알려 준다. 다섯 번째에는 막는다', async () => {
      tx.inviteCode.findFirst.mockResolvedValue(null);
      await expect(service.redeem(account, '000000')).rejects.toMatchObject({ status: 400, message: expect.stringContaining('4번') });
      expect(tx.inviteAttempt.create).toHaveBeenCalled();
      tx.inviteAttempt.count.mockResolvedValueOnce(4).mockResolvedValueOnce(4);
      await expect(service.redeem(account, '000000')).rejects.toMatchObject({ status: 429 });
    });

    it('막힌 동안에는 맞는 코드도 받지 않는다(계정별 5번, 전체 50번)', async () => {
      tx.inviteAttempt.count.mockResolvedValueOnce(5).mockResolvedValueOnce(5);
      await expect(service.redeem(account, '123456')).rejects.toMatchObject({ status: 429 });
      tx.inviteAttempt.count.mockResolvedValueOnce(0).mockResolvedValueOnce(50);
      await expect(service.redeem(account, '123456')).rejects.toMatchObject({ status: 429 });
      expect(tx.inviteCode.findFirst).not.toHaveBeenCalled();
    });

    it('계정을 바꾼 단원은 이전 연결을 교체하고 세션을 끊는다', async () => {
      tx.authAccount.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'old', providerUserId: 'k0' });
      await service.redeem(account, '123456');
      expect(tx.authAccount.delete).toHaveBeenCalledWith({ where: { id: 'old' } });
      expect(tx.refreshToken.updateMany).toHaveBeenCalled();
    });

    it('이미 다른 단원의 계정이면 409이고 코드를 쓰지 않는다', async () => {
      tx.authAccount.findUnique.mockResolvedValueOnce({ memberId: 'x' });
      await expect(service.redeem(account, '123456')).rejects.toMatchObject({ status: 409 });
      expect(tx.inviteCode.update).not.toHaveBeenCalled();
    });
  });

  it('남은 정보를 적으면 운영진 알림을 예약한다', async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    Object.assign(member, { updateMany });
    await service.completeOnboarding('m1', { kakaoTalkId: 'sky', privacyConsent: true } as never);
    expect(queue.schedule).toHaveBeenCalledWith(expect.objectContaining({ type: 'MEMBER_JOINED', payload: { memberId: 'm1' } }));
    updateMany.mockResolvedValue({ count: 0 });
    queue.schedule.mockClear();
    await expect(service.completeOnboarding('m1', { kakaoTalkId: 'sky' } as never)).rejects.toMatchObject({ status: 409 });
    expect(queue.schedule).not.toHaveBeenCalled();
  });

  it('내 연락처는 카카오톡 ID를 바꾸고, 전화번호를 비우면 그대로 둔다', async () => {
    const update = vi.fn().mockResolvedValue({});
    Object.assign(member, { update });
    await service.updateContact('m1', { kakaoTalkId: 'sky', phone: '' } as never);
    expect(update.mock.calls[0]![0]).toEqual({ where: { id: 'm1' }, data: { kakaoTalkId: 'sky' } });
    await service.updateContact('m1', { kakaoTalkId: 'sky', phone: '01012345678' } as never);
    expect(update.mock.calls[1]![0].data.phoneEncrypted).toMatch(/^v1\./);
  });

  it('목록: 상태를 나누고, 운영진에게는 관리자의 코드를 비운다', async () => {
    const code = (over = {}) => ({ codeEncrypted: cipher.encrypt('111111'), expiresAt: new Date('2027-01-02'), usedAt: null, revokedAt: null, ...over });
    const row = (id: string, accounts: number, codes: unknown[], role = 'MEMBER') => ({
      id, name: id, role, memberType: 'NEW', part: null, _count: { authAccounts: accounts }, inviteCodes: codes,
    });
    member.findMany.mockResolvedValue([
      row('none', 0, []),
      row('waiting', 0, [code()]),
      row('expired', 0, [code({ expiresAt: new Date('2026-12-31') })]),
      row('joined', 1, [code({ usedAt: new Date() })]),
      row('boss', 0, [code()], 'ADMIN'),
    ]);
    const items = await service.list(staff);
    expect(items.map((i) => [i.status, i.code])).toEqual([
      ['NOT_ISSUED', null],
      ['PENDING', '111111'],
      ['EXPIRED', null],
      ['JOINED', null],
      ['PENDING', null],
    ]);
    expect(items[4]!.restricted).toBe(true);
  });
});

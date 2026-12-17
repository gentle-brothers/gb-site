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
  const service = new InvitesService(prisma as never, cipher);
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

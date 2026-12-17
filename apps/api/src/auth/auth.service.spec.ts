import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  const tx = {
    authAccount: { create: vi.fn(), findMany: vi.fn(), delete: vi.fn() },
    $queryRaw: vi.fn(),
  };
  const prisma = {
    authAccount: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
    },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  let service: AuthService;

  beforeEach(async () => {
    vi.resetAllMocks();
    prisma.$transaction.mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx));
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(AuthService);
  });

  describe('findMember', () => {
    it('연결된 계정이 있으면 그 단원을 돌려준다', async () => {
      prisma.authAccount.findUnique.mockResolvedValue({ member: { id: 'm1' } });
      await expect(service.findMember('KAKAO', { id: '123', nickname: '홍길동' })).resolves.toEqual({ id: 'm1' });
    });

    it('처음 보는 계정이면 아무것도 만들지 않고 null', async () => {
      prisma.authAccount.findUnique.mockResolvedValue(null);
      await expect(service.findMember('GOOGLE', { id: 'g1', nickname: 'Kim' })).resolves.toBeNull();
      expect(prisma.authAccount.create).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('linkAccount', () => {
    const profile = { id: 'g1', nickname: 'Kim' };

    it('아무에게도 연결되지 않은 계정이면 연결한다', async () => {
      prisma.authAccount.findUnique.mockResolvedValue(null);
      await service.linkAccount('m1', 'GOOGLE', profile);
      expect(prisma.authAccount.create).toHaveBeenCalledWith({
        data: { provider: 'GOOGLE', providerUserId: 'g1', memberId: 'm1' },
      });
    });

    it('이미 내 계정이면 아무것도 하지 않고 성공한다', async () => {
      prisma.authAccount.findUnique.mockResolvedValue({ memberId: 'm1' });
      await service.linkAccount('m1', 'GOOGLE', profile);
      expect(prisma.authAccount.create).not.toHaveBeenCalled();
    });

    it('다른 단원에 연결된 계정이면 ACCOUNT_ALREADY_LINKED', async () => {
      prisma.authAccount.findUnique.mockResolvedValue({ memberId: 'other' });
      const error = await service.linkAccount('m1', 'GOOGLE', profile).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ConflictException);
      expect((error as ConflictException).getResponse()).toMatchObject({ code: 'ACCOUNT_ALREADY_LINKED' });
      expect(prisma.authAccount.create).not.toHaveBeenCalled();
    });

    it('이 단원에 같은 수단이 이미 있으면 PROVIDER_ALREADY_LINKED', async () => {
      prisma.authAccount.findUnique.mockResolvedValue(null);
      prisma.authAccount.create.mockRejectedValue(new Error('unique violation'));
      prisma.authAccount.findFirst.mockResolvedValue({ id: 'a1' });
      const error = await service.linkAccount('m1', 'GOOGLE', profile).catch((e: unknown) => e);
      expect((error as ConflictException).getResponse()).toMatchObject({ code: 'PROVIDER_ALREADY_LINKED' });
    });
  });

  describe('listAccounts', () => {
    it('providerUserId는 내려주지 않는다', async () => {
      const linkedAt = new Date();
      prisma.authAccount.findMany.mockResolvedValue([
        { provider: 'KAKAO', providerUserId: 'secret-id', createdAt: linkedAt },
      ]);
      const items = await service.listAccounts('m1');
      expect(items).toEqual([{ provider: 'KAKAO', linkedAt }]);
    });
  });

  describe('unlinkAccount', () => {
    it('두 개 이상이면 해당 수단을 해제한다 (단원 행을 먼저 잠근다)', async () => {
      tx.authAccount.findMany.mockResolvedValue([
        { id: 'a1', provider: 'KAKAO' },
        { id: 'a2', provider: 'GOOGLE' },
      ]);
      await service.unlinkAccount('m1', 'GOOGLE');
      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(tx.authAccount.delete).toHaveBeenCalledWith({ where: { id: 'a2' } });
    });

    it('마지막 하나는 해제할 수 없다 (LAST_ACCOUNT)', async () => {
      tx.authAccount.findMany.mockResolvedValue([{ id: 'a1', provider: 'KAKAO' }]);
      const error = await service.unlinkAccount('m1', 'KAKAO').catch((e: unknown) => e);
      expect((error as ConflictException).getResponse()).toMatchObject({ code: 'LAST_ACCOUNT' });
      expect(tx.authAccount.delete).not.toHaveBeenCalled();
    });

    it('연결되지 않은 수단이면 404', async () => {
      tx.authAccount.findMany.mockResolvedValue([{ id: 'a1', provider: 'KAKAO' }]);
      await expect(service.unlinkAccount('m1', 'GOOGLE')).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});

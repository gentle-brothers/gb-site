import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { hashToken, TokenService } from './token.service.js';

describe('TokenService', () => {
  const refreshToken = {
    create: vi.fn(),
    findUnique: vi.fn(),
    updateMany: vi.fn(),
  };
  let service: TokenService;

  const member = { id: 'm1', role: 'MEMBER', status: 'ACTIVE' };
  const stored = (over: Record<string, unknown> = {}) => ({
    id: 't1',
    familyId: 'f1',
    revokedAt: null,
    expiresAt: new Date(Date.now() + 60_000),
    member,
    ...over,
  });

  beforeEach(async () => {
    vi.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        TokenService,
        { provide: PrismaService, useValue: { refreshToken } },
        { provide: JwtService, useValue: { signAsync: vi.fn().mockResolvedValue('access') } },
      ],
    }).compile();
    service = module.get(TokenService);
  });

  it('issue는 원문이 아니라 해시만 저장한다', async () => {
    const tokens = await service.issue(member);
    const saved = refreshToken.create.mock.calls[0][0].data;
    expect(tokens.accessToken).toBe('access');
    expect(saved.tokenHash).toBe(hashToken(tokens.refreshToken));
    expect(saved.tokenHash).not.toBe(tokens.refreshToken);
  });

  it('rotate는 기존 토큰을 폐기하고 같은 가족의 새 토큰을 발급한다', async () => {
    refreshToken.findUnique.mockResolvedValue(stored());
    refreshToken.updateMany.mockResolvedValue({ count: 1 });
    const tokens = await service.rotate('raw');
    expect(refreshToken.updateMany).toHaveBeenCalledWith({
      where: { id: 't1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(refreshToken.create.mock.calls[0][0].data.familyId).toBe('f1');
    expect(tokens.refreshToken).not.toBe('raw');
  });

  it('이미 폐기된 토큰이 다시 오면 가족 전체를 폐기하고 거절한다', async () => {
    refreshToken.findUnique.mockResolvedValue(stored({ revokedAt: new Date() }));
    await expect(service.rotate('raw')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(refreshToken.updateMany).toHaveBeenCalledWith({
      where: { familyId: 'f1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(refreshToken.create).not.toHaveBeenCalled();
  });

  it.each([
    ['모르는 토큰', null],
    ['만료된 토큰', stored({ expiresAt: new Date(Date.now() - 1) })],
    ['탈단한 단원', stored({ member: { ...member, status: 'LEFT' } })],
  ])('%s은 거절한다', async (_name, row) => {
    refreshToken.findUnique.mockResolvedValue(row);
    await expect(service.rotate('raw')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(refreshToken.create).not.toHaveBeenCalled();
  });

  it('동시에 같은 토큰으로 회전하면 한쪽만 성공한다', async () => {
    refreshToken.findUnique.mockResolvedValue(stored());
    refreshToken.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.rotate('raw')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(refreshToken.create).not.toHaveBeenCalled();
  });

  it('revoke는 모르는 토큰이면 아무것도 하지 않는다', async () => {
    refreshToken.findUnique.mockResolvedValue(null);
    await service.revoke('raw');
    expect(refreshToken.updateMany).not.toHaveBeenCalled();
  });
});

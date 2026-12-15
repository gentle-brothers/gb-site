import { Test } from '@nestjs/testing';
import { MembersService } from '../members/members.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';

describe('AuthService.findOrCreateMemberByKakao', () => {
  const tx = { authAccount: { create: vi.fn() } };
  const prisma = {
    authAccount: { findUnique: vi.fn() },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const members = { createPending: vi.fn() };
  let service: AuthService;

  beforeEach(async () => {
    vi.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: MembersService, useValue: members },
      ],
    }).compile();
    service = module.get(AuthService);
  });

  it('연결된 계정이 있으면 그 단원을 돌려준다', async () => {
    prisma.authAccount.findUnique.mockResolvedValue({ member: { id: 'm1' } });
    await expect(service.findOrCreateMemberByKakao({ id: '123', nickname: '홍길동' })).resolves.toEqual({ id: 'm1' });
    expect(members.createPending).not.toHaveBeenCalled();
  });

  it('처음이면 가입 대기 단원과 카카오 계정을 함께 만든다', async () => {
    prisma.authAccount.findUnique.mockResolvedValue(null);
    members.createPending.mockResolvedValue({ id: 'm2', status: 'PENDING' });
    const member = await service.findOrCreateMemberByKakao({ id: '123', nickname: '홍길동' });
    expect(members.createPending).toHaveBeenCalledWith('홍길동', tx);
    expect(tx.authAccount.create).toHaveBeenCalledWith({
      data: { provider: 'KAKAO', providerUserId: '123', memberId: 'm2' },
    });
    expect(member.id).toBe('m2');
  });

  it('닉네임이 없으면 기본 이름을 쓴다', async () => {
    prisma.authAccount.findUnique.mockResolvedValue(null);
    members.createPending.mockResolvedValue({ id: 'm3' });
    await service.findOrCreateMemberByKakao({ id: '9', nickname: null });
    expect(members.createPending).toHaveBeenCalledWith('카카오 사용자', tx);
  });

  it('동시에 첫 로그인해서 생성이 실패하면 먼저 만들어진 단원을 쓴다', async () => {
    prisma.authAccount.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ member: { id: 'm4' } });
    members.createPending.mockResolvedValue({ id: 'dup' });
    tx.authAccount.create.mockRejectedValue(new Error('unique violation'));
    await expect(service.findOrCreateMemberByKakao({ id: '1', nickname: 'a' })).resolves.toEqual({ id: 'm4' });
  });
});

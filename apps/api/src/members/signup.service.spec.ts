import { BadRequestException, ConflictException } from '@nestjs/common';
import { MemberStatus, signupRequestSchema } from '@gentle-brothers/shared';
import { SignupService } from './signup.service.js';

const PART_ID = '0198f3a2-7b1c-7000-8000-000000000001';
const input = signupRequestSchema.parse({
  partId: PART_ID,
  name: ' 홍길동 ',
  kakaoTalkId: 'gildong_k',
  phone: '010-1234-5678',
  privacyConsent: true,
});

describe('SignupService', () => {
  const member = { findUnique: vi.fn(), update: vi.fn() };
  const part = { findUnique: vi.fn() };
  const cipher = { encrypt: vi.fn((v: string) => `enc(${v})`) };
  const service = new SignupService({ member, part } as never, cipher as never);

  const stored = (over: object = {}) => ({
    status: MemberStatus.PENDING,
    appliedAt: null,
    rejectedAt: null,
    ...over,
  });

  beforeEach(() => {
    vi.resetAllMocks();
    cipher.encrypt.mockImplementation((v: string) => `enc(${v})`);
    part.findUnique.mockResolvedValue({ isActive: true });
  });

  describe('submit', () => {
    it('처음 신청하면 신청 정보, 동의 시각, 신청 시각을 저장하고 전화번호는 암호화한다', async () => {
      member.findUnique
        .mockResolvedValueOnce(stored())
        .mockResolvedValueOnce({ appliedAt: new Date(), part: { name: '첼로' } });
      await service.submit('m1', input);

      const { data } = member.update.mock.calls[0]![0] as { data: Record<string, unknown> };
      expect(data).toMatchObject({
        name: '홍길동',
        partId: PART_ID,
        kakaoTalkId: 'gildong_k',
        phoneEncrypted: 'enc(01012345678)',
        rejectReason: null,
        rejectedAt: null,
      });
      expect(data.appliedAt).toBeInstanceOf(Date);
      expect(data.privacyConsentedAt).toBeInstanceOf(Date);
      expect(JSON.stringify(data)).not.toContain('010-1234');
    });

    it('대기 중에 고치면 신청 시각을 유지한다', async () => {
      const appliedAt = new Date('2026-12-16T05:20:00Z');
      member.findUnique
        .mockResolvedValueOnce(stored({ appliedAt }))
        .mockResolvedValueOnce({ appliedAt, part: { name: '첼로' } });
      await service.submit('m1', input);
      const { data } = member.update.mock.calls[0]![0] as { data: { appliedAt: Date } };
      expect(data.appliedAt).toBe(appliedAt);
    });

    it('반려 뒤 다시 신청하면 사유를 지우고 신청 시각을 새로 잡는다', async () => {
      const old = new Date('2026-12-01T00:00:00Z');
      member.findUnique
        .mockResolvedValueOnce(stored({ appliedAt: old, rejectedAt: new Date() }))
        .mockResolvedValueOnce({ appliedAt: new Date(), part: { name: '첼로' } });
      await service.submit('m1', input);
      const { data } = member.update.mock.calls[0]![0] as {
        data: { appliedAt: Date; rejectReason: null; rejectedAt: null };
      };
      expect(data.appliedAt).not.toBe(old);
      expect(data.rejectReason).toBeNull();
      expect(data.rejectedAt).toBeNull();
    });

    it('전화번호를 비우면 이미 낸 번호를 지우지 않는다', async () => {
      member.findUnique
        .mockResolvedValueOnce(stored())
        .mockResolvedValueOnce({ appliedAt: new Date(), part: null });
      await service.submit('m1', { ...input, phone: undefined });
      const { data } = member.update.mock.calls[0]![0] as { data: object };
      expect(data).not.toHaveProperty('phoneEncrypted');
      expect(cipher.encrypt).not.toHaveBeenCalled();
    });

    it('승인된 단원은 신청할 수 없다', async () => {
      member.findUnique.mockResolvedValueOnce(stored({ status: MemberStatus.ACTIVE }));
      await expect(service.submit('m1', input)).rejects.toThrow(ConflictException);
      expect(member.update).not.toHaveBeenCalled();
    });

    it.each([null, { isActive: false }])('없거나 비공개인 파트(%j)는 고를 수 없다', async (found) => {
      member.findUnique.mockResolvedValueOnce(stored());
      part.findUnique.mockResolvedValue(found);
      await expect(service.submit('m1', input)).rejects.toThrow(BadRequestException);
      expect(member.update).not.toHaveBeenCalled();
    });
  });

  describe('getMine', () => {
    const base = {
      name: '카카오닉네임',
      partId: null,
      part: null,
      kakaoTalkId: null,
      phoneEncrypted: null,
      appliedAt: null,
      rejectedAt: null,
      rejectReason: null,
    };

    it('신청 전에는 이름을 비워 내려준다', async () => {
      member.findUnique.mockResolvedValue(base);
      expect(await service.getMine('m1')).toMatchObject({ state: 'NOT_APPLIED', name: '' });
    });

    it('대기 중이면 전화번호 값 없이 입력 여부만 알려준다', async () => {
      member.findUnique.mockResolvedValue({
        ...base,
        name: '홍길동',
        appliedAt: new Date('2026-12-16T05:20:00Z'),
        phoneEncrypted: 'v1.x.y.z',
        part: { name: '첼로' },
        partId: PART_ID,
      });
      const mine = await service.getMine('m1');
      expect(mine).toMatchObject({ state: 'WAITING', hasPhone: true, partName: '첼로' });
      expect(JSON.stringify(mine)).not.toContain('v1.x.y.z');
    });

    it('반려됐으면 사유를 알려준다', async () => {
      member.findUnique.mockResolvedValue({
        ...base,
        appliedAt: new Date(),
        rejectedAt: new Date(),
        rejectReason: '명단에 없는 이름이에요',
      });
      expect(await service.getMine('m1')).toMatchObject({
        state: 'REJECTED',
        rejectReason: '명단에 없는 이름이에요',
      });
    });
  });
});

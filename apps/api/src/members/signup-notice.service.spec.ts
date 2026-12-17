import { SignupNoticeService } from './signup-notice.service.js';

describe('가입 처리 알림', () => {
  const prisma = { memberApprovalLog: { findUnique: vi.fn(), findFirst: vi.fn() } };
  const handlers = new Map<string, (job: any) => Promise<any>>();
  const queue = { register: (type: string, h: any) => handlers.set(type, h), schedule: vi.fn() };
  new SignupNoticeService(prisma as never, queue as never).onModuleInit();
  const run = () => handlers.get('SIGNUP_DECIDED')!({ payload: { logId: 'l' } });

  it('신청자에게 보내고, 병합이면 기존 단원에게 보낸다. 반려 사유는 넣지 않는다', async () => {
    prisma.memberApprovalLog.findFirst.mockResolvedValue({ id: 'l' });
    prisma.memberApprovalLog.findUnique.mockResolvedValue({ id: 'l', memberId: 'a', action: 'REJECT', reason: '비밀' });
    const rejected = await run();
    expect(rejected.memberIds).toEqual(['a']);
    expect(JSON.stringify(rejected.message)).not.toContain('비밀');
    prisma.memberApprovalLog.findUnique.mockResolvedValue({ id: 'l', memberId: 'a', action: 'MERGE', mergedIntoId: 't' });
    expect((await run()).memberIds).toEqual(['t']);
  });

  it('보내기 전에 다시 처리됐으면 보내지 않는다', async () => {
    prisma.memberApprovalLog.findUnique.mockResolvedValue({ id: 'l', memberId: 'a', action: 'APPROVE' });
    prisma.memberApprovalLog.findFirst.mockResolvedValue({ id: 'newer' });
    expect(await run()).toBeNull();
  });
});

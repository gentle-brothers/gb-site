import { attendancePolicySchema } from '@gentle-brothers/shared';
import { ALLOW_NEW_MEMBER_KEY, ALLOW_PENDING_KEY } from '../common/member-access.decorator.js';
import { ALLOW_PART_LEADER_KEY } from '../common/part-leader.decorator.js';
import { ROLES_KEY } from '../common/roles.decorator.js';
import { AttendancePolicyController } from './attendance-policy.controller.js';
import { AttendancePolicyService } from './attendance-policy.service.js';

const valid = {
  lateAfterMin: 10,
  earlyLeaveBeforeMin: 10,
  promotionAttendCount: 3,
  scorePresent: 1.0,
  scoreLate: 0.5,
  scoreEarlyLeave: 0.5,
  scoreLateAndEarly: 0.5,
};
const messages = (input: object) => {
  const result = attendancePolicySchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => i.message);
};

describe('출석 규칙 입력 검증', () => {
  it('기본값은 통과한다', () => {
    expect(attendancePolicySchema.safeParse(valid).success).toBe(true);
  });

  it('점수에 소수 둘째 자리가 있으면 거절한다 (1.25)', () => {
    expect(messages({ ...valid, scoreLate: 1.25 })).toContain('점수는 소수점 첫째 자리까지 입력할 수 있어요 (예: 0.5)');
    expect(attendancePolicySchema.safeParse({ ...valid, scorePresent: 0.55 }).success).toBe(false);
  });

  it('점수는 0.0 ~ 9.9, 소수점 1자리는 통과한다', () => {
    expect(attendancePolicySchema.safeParse({ ...valid, scorePresent: 0 }).success).toBe(true);
    expect(attendancePolicySchema.safeParse({ ...valid, scorePresent: 9.9 }).success).toBe(true);
    expect(attendancePolicySchema.safeParse({ ...valid, scorePresent: 0.3 }).success).toBe(true);
    expect(attendancePolicySchema.safeParse({ ...valid, scorePresent: 10 }).success).toBe(false);
    expect(attendancePolicySchema.safeParse({ ...valid, scorePresent: -0.5 }).success).toBe(false);
  });

  it('분은 0 ~ 180 정수', () => {
    expect(attendancePolicySchema.safeParse({ ...valid, lateAfterMin: 0 }).success).toBe(true);
    expect(attendancePolicySchema.safeParse({ ...valid, lateAfterMin: 180 }).success).toBe(true);
    expect(attendancePolicySchema.safeParse({ ...valid, lateAfterMin: 181 }).success).toBe(false);
    expect(attendancePolicySchema.safeParse({ ...valid, earlyLeaveBeforeMin: -1 }).success).toBe(false);
    expect(attendancePolicySchema.safeParse({ ...valid, earlyLeaveBeforeMin: 7.5 }).success).toBe(false);
  });

  it('전환 기준 횟수는 1 이상의 정수', () => {
    expect(attendancePolicySchema.safeParse({ ...valid, promotionAttendCount: 0 }).success).toBe(false);
    expect(attendancePolicySchema.safeParse({ ...valid, promotionAttendCount: 1 }).success).toBe(true);
    expect(attendancePolicySchema.safeParse({ ...valid, promotionAttendCount: 2.5 }).success).toBe(false);
  });

  it('빠진 항목이나 숫자가 아닌 값은 거절한다', () => {
    const { scoreLate: _omit, ...partial } = valid;
    expect(attendancePolicySchema.safeParse(partial).success).toBe(false);
    expect(attendancePolicySchema.safeParse({ ...valid, scoreLate: '0.5' }).success).toBe(false);
  });
});

describe('AttendancePolicyController', () => {
  it('운영진 이상만 쓰고 파트장, 신입, 승인 대기에게는 열지 않는다', () => {
    expect(Reflect.getMetadata(ROLES_KEY, AttendancePolicyController)).toBe('STAFF');
    expect(Reflect.getMetadata(ALLOW_PART_LEADER_KEY, AttendancePolicyController)).toBeUndefined();
    expect(Reflect.getMetadata(ALLOW_NEW_MEMBER_KEY, AttendancePolicyController)).toBeUndefined();
    expect(Reflect.getMetadata(ALLOW_PENDING_KEY, AttendancePolicyController)).toBeUndefined();
  });
});

describe('AttendancePolicyService', () => {
  const attendancePolicy = { findFirst: vi.fn(), create: vi.fn() };
  const service = new AttendancePolicyService({ attendancePolicy } as never);

  const row = (over: Record<string, unknown> = {}) => ({
    id: 'p1',
    lateAfterMin: 10,
    earlyLeaveBeforeMin: 10,
    promotionAttendCount: 3,
    scorePresent: '1.0',
    scoreLate: '0.5',
    scoreEarlyLeave: '0.5',
    scoreLateAndEarly: '0.5',
    effectiveFrom: new Date('2026-12-16T00:00:00Z'),
    createdAt: new Date('2026-12-16T00:00:00Z'),
    ...over,
  });

  beforeEach(() => vi.resetAllMocks());

  it('현재 규칙은 적용 시작 시각이 지난 것 중 가장 최근 것이다', async () => {
    attendancePolicy.findFirst.mockResolvedValue(row());
    const dto = await service.getCurrent();
    expect(dto).toMatchObject({ lateAfterMin: 10, scorePresent: 1, scoreLate: 0.5, effectiveFrom: '2026-12-16T00:00:00.000Z' });
    const args = attendancePolicy.findFirst.mock.calls[0]![0];
    expect(args.where.effectiveFrom.lte).toBeInstanceOf(Date);
    expect(args.orderBy).toEqual([{ effectiveFrom: 'desc' }, { createdAt: 'desc' }]);
  });

  it('규칙이 없으면 404', async () => {
    attendancePolicy.findFirst.mockResolvedValue(null);
    await expect(service.getCurrent()).rejects.toMatchObject({ status: 404 });
  });

  it('지각 기준을 10분에서 15분으로 바꾸면 새 행을 만들고 이후 현재 규칙이 15분이다', async () => {
    attendancePolicy.findFirst.mockResolvedValueOnce(row());
    attendancePolicy.create.mockImplementation(({ data }: { data: Record<string, unknown> }) =>
      Promise.resolve(row({ ...data, id: 'p2' })),
    );
    const saved = await service.save({ ...valid, lateAfterMin: 15 });
    expect(saved.lateAfterMin).toBe(15);
    expect(saved.id).toBe('p2');
    const data = attendancePolicy.create.mock.calls[0]![0].data;
    expect(data.lateAfterMin).toBe(15);
    expect(data.effectiveFrom).toBeInstanceOf(Date);

    attendancePolicy.findFirst.mockResolvedValueOnce(row({ id: 'p2', lateAfterMin: 15 }));
    expect((await service.getCurrent()).lateAfterMin).toBe(15);
  });

  it('점수는 문자열 소수점 1자리로 저장하고 기존 행은 고치지 않는다', async () => {
    attendancePolicy.findFirst.mockResolvedValue(row());
    attendancePolicy.create.mockResolvedValue(row({ id: 'p2' }));
    await service.save({ ...valid, scoreLate: 0.3, scorePresent: 2 });
    const data = attendancePolicy.create.mock.calls[0]![0].data;
    expect(data.scoreLate).toBe('0.3');
    expect(data.scorePresent).toBe('2.0');
  });

  it('값이 모두 같으면 새 행을 만들지 않는다', async () => {
    attendancePolicy.findFirst.mockResolvedValue(row());
    const saved = await service.save(valid);
    expect(saved.id).toBe('p1');
    expect(attendancePolicy.create).not.toHaveBeenCalled();
  });
});

import { BadRequestException, ConflictException } from '@nestjs/common';
import { ApiErrorCode, registerMemberSchema } from '@gentle-brothers/shared';
import { RegistrationService } from './registration.service.js';

const ACTOR = '0198f3a2-7b1c-7000-8000-0000000000c1';
const CELLO = '0198f3a2-7b1c-7000-8000-000000000001';
const FLUTE = '0198f3a2-7b1c-7000-8000-000000000002';
const TRUMPET = '0198f3a2-7b1c-7000-8000-000000000003';

const codeOf = (error: unknown) =>
  ((error as BadRequestException).getResponse() as { code: string }).code;

describe('RegistrationService', () => {
  const member = { findMany: vi.fn(), createMany: vi.fn() };
  const part = { findMany: vi.fn(), findUnique: vi.fn() };
  const legacyAttendance = { createMany: vi.fn() };
  const legacyYearScore = { createMany: vi.fn() };
  const prisma = {
    member,
    part,
    legacyAttendance,
    legacyYearScore,
    $executeRawUnsafe: vi.fn(),
    $transaction: vi.fn(),
  };
  const cipher = { encrypt: vi.fn((v: string) => `enc(${v})`) };
  const invites = { issueWithin: vi.fn(), issueManyWithin: vi.fn() };
  const service = new RegistrationService(prisma as never, cipher as never, invites as never);

  const row = (over: Partial<Record<string, string>> = {}) => ({
    name: '홍길동',
    part: '첼로',
    joinedAt: '2023-03',
    memberType: '정단원',
    position: '단원',
    kakaoTalkId: '',
    phone: '',
    attendanceDates: '',
    ...over,
  });

  beforeEach(() => {
    vi.resetAllMocks();
    cipher.encrypt.mockImplementation((v: string) => `enc(${v})`);
    prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(prisma));
    part.findMany.mockResolvedValue([
      { id: CELLO, name: '첼로', isActive: true },
      { id: FLUTE, name: '플루트', isActive: true },
      { id: TRUMPET, name: '트럼펫', isActive: false },
    ]);
    member.findMany.mockResolvedValue([]);
  });

  describe('inviteBulk', () => {
    const rows = [
      { name: '김하늘', partId: CELLO },
      { name: '김하늘', partId: CELLO },
      { name: '', partId: CELLO },
      { name: '박서준', partId: 'nope' },
    ];

    it('미리보기는 줄마다 결과만 주고 저장하지 않는다', async () => {
      part.findMany.mockResolvedValue([{ id: CELLO }]);
      const result = await service.inviteBulk(ACTOR, { rows, dryRun: true, memberType: 'NEW' });
      expect(result.rows.map((r) => r.status)).toEqual(['OK', 'DUPLICATE', 'ERROR', 'ERROR']);
      expect(member.createMany).not.toHaveBeenCalled();
    });

    it('정상인 줄만 등록하고 코드를 붙여 준다', async () => {
      part.findMany.mockResolvedValue([{ id: CELLO }]);
      invites.issueManyWithin.mockResolvedValue([{ code: '111111', expiresAt: 'x' }]);
      const result = await service.inviteBulk(ACTOR, { rows, dryRun: false, memberType: 'NEW' });
      expect(member.createMany.mock.calls[0]![0].data).toHaveLength(1);
      expect(member.createMany.mock.calls[0]![0].data[0]).toMatchObject({ name: '김하늘', memberType: 'NEW' });
      expect(result.rows[0]!.invite).toMatchObject({ code: '111111' });
      expect(result.rows[1]!.invite).toBeUndefined();
    });
  });

  describe('bulk', () => {
    it('201행 이상은 BULK_TOO_MANY_ROWS로 거절하고 아무것도 읽지 않는다', async () => {
      const error = await service
        .bulk(ACTOR, { rows: Array.from({ length: 201 }, () => row()), dryRun: false })
        .catch((e: unknown) => e);
      expect(codeOf(error)).toBe(ApiErrorCode.BULK_TOO_MANY_ROWS);
      expect(part.findMany).not.toHaveBeenCalled();
    });

    it('정상 행만 저장하고 오류 행은 이유와 함께 돌려준다', async () => {
      const result = await service.bulk(ACTOR, {
        rows: [row(), row({ name: '이도윤', part: '바이올린' }), row({ name: '김서연', part: '플루트', memberType: '신입' })],
        dryRun: false,
      });
      expect(result.summary).toEqual({ ok: 2, duplicate: 0, error: 1 });
      expect(result.rows[1]).toMatchObject({ index: 2, status: 'ERROR', reason: '없는 파트예요 (바이올린)' });
      const { data } = member.createMany.mock.calls[0]![0] as { data: { name: string; status: string; partId: string }[] };
      expect(data.map((d) => d.name)).toEqual(['홍길동', '김서연']);
      expect(data.every((d) => d.status === 'ACTIVE')).toBe(true);
    });

    it('이미 있는 단원은 건너뛰고(멱등) 새 단원만 저장한다', async () => {
      member.findMany.mockResolvedValue([{ name: '홍길동', partId: CELLO }]);
      const result = await service.bulk(ACTOR, {
        rows: [row(), row({ name: '박민수' })],
        dryRun: false,
      });
      expect(result.rows[0]).toMatchObject({ status: 'DUPLICATE', reason: '이미 등록된 단원이에요' });
      expect(result.summary).toEqual({ ok: 1, duplicate: 1, error: 0 });
      const { data } = member.createMany.mock.calls[0]![0] as { data: { name: string }[] };
      expect(data.map((d) => d.name)).toEqual(['박민수']);
    });

    it('전부 이미 있는 파일을 다시 올리면 아무것도 저장하지 않는다', async () => {
      member.findMany.mockResolvedValue([{ name: '홍길동', partId: CELLO }]);
      const result = await service.bulk(ACTOR, { rows: [row()], dryRun: false });
      expect(result.summary.ok).toBe(0);
      expect(member.createMany).not.toHaveBeenCalled();
    });

    it('파일 안에서 같은 이름과 파트가 또 나오면 뒤쪽 행이 중복이다(대소문자, 공백 무시)', async () => {
      const result = await service.bulk(ACTOR, { rows: [row(), row({ name: ' 홍길동 ' })], dryRun: false });
      expect(result.rows.map((r) => r.status)).toEqual(['OK', 'DUPLICATE']);
    });

    it('이름이 같아도 파트가 다르면 다른 단원이다', async () => {
      const result = await service.bulk(ACTOR, { rows: [row(), row({ part: '플루트' })], dryRun: false });
      expect(result.rows.map((r) => r.status)).toEqual(['OK', 'OK']);
    });

    it('비공개 파트도 등록하되 알려 준다', async () => {
      const result = await service.bulk(ACTOR, { rows: [row({ part: '트럼펫' })], dryRun: false });
      expect(result.rows[0]).toMatchObject({ status: 'OK', note: '비공개 파트' });
    });

    it.each([
      [{ name: ' ' }, '이름을 입력해 주세요'],
      [{ part: '' }, '파트를 입력해 주세요'],
      [{ joinedAt: '' }, '입단년월을 입력해 주세요'],
      [{ joinedAt: '2023' }, '입단년월은 2023-03처럼 입력해 주세요'],
      [{ joinedAt: '2023-13' }, '월은 1~12로 입력해 주세요'],
      [{ joinedAt: '2999-01' }, '입단년월이 미래예요'],
      [{ memberType: '준단원' }, '신분은 정단원 또는 신입으로 입력해 주세요'],
      [{ position: '지휘자' }, '직책은 단원, 수석, 부수석, 악장 중에서 입력해 주세요'],
      [{ attendanceDates: '2024-02-30' }, '날짜는 2024-03-09 형식으로 입력해 주세요'],
      [{ phone: '12ab' }, '전화번호 형식이 맞지 않아요'],
    ])('오류 행 %j → %s', async (over, reason) => {
      const result = await service.bulk(ACTOR, { rows: [row(over)], dryRun: true });
      expect(result.rows[0]).toMatchObject({ status: 'ERROR', reason });
    });

    it('오류 이유에 전화번호와 카카오톡 ID 값을 담지 않는다', async () => {
      const result = await service.bulk(ACTOR, {
        rows: [row({ phone: '010-9999-8888', kakaoTalkId: 'secret_kakao', part: '없는파트' })],
        dryRun: true,
      });
      expect(JSON.stringify(result)).not.toMatch(/9999|secret_kakao/);
    });

    it('신분과 직책을 영문 코드로 보내도 받고, 비우면 정단원과 단원이다', async () => {
      const result = await service.bulk(ACTOR, {
        rows: [row({ memberType: 'NEW', position: 'PRINCIPAL' }), row({ name: '김', memberType: '', position: '' })],
        dryRun: true,
      });
      expect(result.rows[0]).toMatchObject({ memberType: '신입', position: '수석' });
      expect(result.rows[1]).toMatchObject({ memberType: '정단원', position: '단원' });
    });

    it('dryRun은 저장하지 않고 잠금도 잡지 않는다', async () => {
      const result = await service.bulk(ACTOR, { rows: [row()], dryRun: true });
      expect(result.dryRun).toBe(true);
      expect(result.summary.ok).toBe(1);
      expect(member.createMany).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('저장은 잠금을 잡은 트랜잭션 안에서 하고, 전화번호는 암호화하며 출석 날짜를 함께 저장한다', async () => {
      await service.bulk(ACTOR, {
        rows: [row({ phone: '010-1234-5678', attendanceDates: '2024-03-09, 2024-03-16', kakaoTalkId: 'gk' })],
        dryRun: false,
      });
      expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(expect.stringContaining('pg_advisory_xact_lock'));
      const { data } = member.createMany.mock.calls[0]![0] as {
        data: { id: string; phoneEncrypted: string; kakaoTalkId: string }[];
      };
      expect(data[0]).toMatchObject({ phoneEncrypted: 'enc(01012345678)', kakaoTalkId: 'gk' });
      const { data: dates } = legacyAttendance.createMany.mock.calls[0]![0] as {
        data: { memberId: string; date: Date; createdById: string }[];
      };
      expect(dates).toHaveLength(2);
      expect(dates.every((d) => d.memberId === data[0]!.id && d.createdById === ACTOR)).toBe(true);
      expect(dates[0]!.date.toISOString()).toBe('2024-03-09T00:00:00.000Z');
    });
  });

  describe('register', () => {
    const input = registerMemberSchema.parse({
      name: '홍길동',
      partId: CELLO,
      joinedYear: 2023,
      joinedMonth: 3,
      attendanceDates: ['2024-03-09'],
      yearScores: [{ year: 2024, score: 17.5 }],
    });

    beforeEach(() => part.findUnique.mockResolvedValue({ id: CELLO }));

    it('단원과 과거 출석, 연도별 점수를 함께 저장한다(점수는 문자열 소수로)', async () => {
      const { id } = await service.register(ACTOR, input);
      expect(id).toMatch(/^[0-9a-f-]{36}$/);
      expect(legacyAttendance.createMany).toHaveBeenCalled();
      expect(legacyYearScore.createMany).toHaveBeenCalledWith({
        data: [{ memberId: id, year: 2024, score: '17.5' }],
      });
    });

    it('같은 이름과 파트의 단원이 있으면 409 MEMBER_DUPLICATE이고 저장하지 않는다', async () => {
      member.findMany.mockResolvedValue([
        { id: 'x', name: '홍길동', status: 'ACTIVE', joinedYear: 2020, part: { name: '첼로' } },
      ]);
      const error = await service.register(ACTOR, input).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ConflictException);
      expect(codeOf(error)).toBe(ApiErrorCode.MEMBER_DUPLICATE);
      expect(member.createMany).not.toHaveBeenCalled();
    });

    it('allowDuplicate면 중복이어도 등록한다', async () => {
      member.findMany.mockResolvedValue([{ id: 'x', name: '홍길동', status: 'ACTIVE', joinedYear: 2020, part: { name: '첼로' } }]);
      await service.register(ACTOR, { ...input, allowDuplicate: true });
      expect(member.createMany).toHaveBeenCalled();
    });

    it('없는 파트는 400이다', async () => {
      part.findUnique.mockResolvedValue(null);
      const error = await service.register(ACTOR, input).catch((e: unknown) => e);
      expect(codeOf(error)).toBe(ApiErrorCode.PART_NOT_AVAILABLE);
    });
  });
});

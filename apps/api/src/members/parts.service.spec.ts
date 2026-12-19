import { Prisma } from '../generated/prisma/client.js';
import { PartsService } from './parts.service.js';

const knownError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('x', { code, clientVersion: 'test' });

describe('PartsService', () => {
  const part = {
    findMany: vi.fn(),
    aggregate: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
  const member = { count: vi.fn() };
  const event = { count: vi.fn() };
  const postTargetPart = { count: vi.fn() };
  const partGroupPart = { deleteMany: vi.fn() };
  const prisma = {
    part,
    $transaction: vi.fn(),
  };
  const service = new PartsService(prisma as never);

  beforeEach(() => {
    vi.resetAllMocks();
    // 콜백 형태와 배열 형태 트랜잭션 모두 흉내 낸다.
    prisma.$transaction.mockImplementation((arg: unknown) =>
      typeof arg === 'function'
        ? (arg as (tx: unknown) => unknown)({ part, member, event, postTargetPart, partGroupPart })
        : Promise.all(arg as unknown[]),
    );
  });

  it('목록은 순서대로 활동, 휴단 단원 수만 센다', async () => {
    part.findMany.mockResolvedValue([
      { id: 'a', name: '첼로', sortOrder: 1, isActive: true, section: 'STRINGS', _count: { members: 6 } },
    ]);
    await expect(service.list()).resolves.toEqual([
      { id: 'a', name: '첼로', sortOrder: 1, isActive: true, section: 'STRINGS', memberCount: 6 },
    ]);
    const args = part.findMany.mock.calls[0]?.[0] as {
      orderBy: unknown;
      include: { _count: { select: { members: { where: { status: { in: string[] } } } } } };
    };
    expect(args.orderBy).toEqual({ sortOrder: 'asc' });
    expect(args.include._count.select.members.where.status.in).toEqual(['ACTIVE', 'ON_LEAVE']);
  });

  it('가입 신청 선택지는 공개된 파트만 준다', async () => {
    part.findMany.mockResolvedValue([{ id: 'a', name: '첼로' }]);
    await service.options();
    expect(part.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
    );
  });

  it('새 파트는 맨 뒤 순서로 만든다', async () => {
    part.aggregate.mockResolvedValue({ _max: { sortOrder: 14 } });
    part.create.mockResolvedValue({ id: 'n' });
    await service.create('하프');
    expect(part.create).toHaveBeenCalledWith({ data: { name: '하프', section: null, abbreviation: null, sortOrder: 15 } });
  });

  it('악기군을 정해서 만들고, 수정에서 null을 보내면 지운다', async () => {
    part.aggregate.mockResolvedValue({ _max: { sortOrder: 1 } });
    await service.create('플루트', 'WOODWIND');
    expect(part.create).toHaveBeenCalledWith({ data: { name: '플루트', section: 'WOODWIND', abbreviation: null, sortOrder: 2 } });
    await service.update('a', { section: null });
    expect(part.update).toHaveBeenCalledWith({ where: { id: 'a' }, data: { name: undefined, isActive: undefined, section: null } });
  });

  it('파트가 하나도 없으면 1번부터', async () => {
    part.aggregate.mockResolvedValue({ _max: { sortOrder: null } });
    await service.create('첼로');
    expect(part.create).toHaveBeenCalledWith({ data: { name: '첼로', section: null, abbreviation: null, sortOrder: 1 } });
  });

  it('이미 있는 이름이면 409 PART_NAME_TAKEN', async () => {
    part.aggregate.mockResolvedValue({ _max: { sortOrder: 1 } });
    part.create.mockRejectedValue(knownError('P2002'));
    await expect(service.create('첼로')).rejects.toMatchObject({
      status: 409,
      response: expect.objectContaining({ code: 'PART_NAME_TAKEN' }),
    });
    part.update.mockRejectedValue(knownError('P2002'));
    await expect(service.update('a', { name: '첼로' })).rejects.toMatchObject({ status: 409 });
  });

  it('없는 파트를 고치면 404', async () => {
    part.update.mockRejectedValue(knownError('P2025'));
    await expect(service.update('x', { isActive: false })).rejects.toMatchObject({ status: 404 });
  });

  it('공개 여부만 바꾸면 이름은 건드리지 않는다', async () => {
    part.update.mockResolvedValue({});
    await service.update('a', { isActive: false });
    expect(part.update).toHaveBeenCalledWith({
      where: { id: 'a' },
      data: { name: undefined, isActive: false, section: undefined },
    });
  });

  describe('삭제', () => {
    it('단원이 없으면 삭제한다', async () => {
      member.count.mockResolvedValue(0);
      part.delete.mockResolvedValue({});
      await service.remove('a');
      expect(part.delete).toHaveBeenCalledWith({ where: { id: 'a' } });
    });

    it('탈단, 승인 대기를 포함해 단원이 한 명이라도 있으면 409 PART_IN_USE', async () => {
      member.count.mockResolvedValue(3);
      const error = await service.remove('a').catch((e) => e);
      expect(error.getResponse()).toMatchObject({ code: 'PART_IN_USE', details: { memberCount: 3 } });
      expect(member.count).toHaveBeenCalledWith({ where: { partId: 'a' } });
      expect(part.delete).not.toHaveBeenCalled();
    });

    it('공지나 소식의 대상으로 쓰인 파트는 409 PART_IN_USE', async () => {
      member.count.mockResolvedValue(0);
      event.count.mockResolvedValue(0);
      postTargetPart.count.mockResolvedValue(3);
      const error = await service.remove('p1').catch((e) => e);
      expect(error.getResponse()).toMatchObject({ code: 'PART_IN_USE', details: { postCount: 3 } });
      expect(part.delete).not.toHaveBeenCalled();
    });

    it('일정 대상으로 쓰인 파트는 409 PART_IN_USE', async () => {
      member.count.mockResolvedValue(0);
      event.count.mockResolvedValue(2);
      const error = await service.remove('a').catch((e) => e);
      expect(error.getResponse()).toMatchObject({ code: 'PART_IN_USE', details: { eventCount: 2 } });
      expect(part.delete).not.toHaveBeenCalled();
      expect(partGroupPart.deleteMany).not.toHaveBeenCalled();
    });

    it('파트 묶음에 든 파트는 묶음에서 빼고 삭제한다', async () => {
      member.count.mockResolvedValue(0);
      event.count.mockResolvedValue(0);
      part.delete.mockResolvedValue({});
      await service.remove('a');
      expect(partGroupPart.deleteMany).toHaveBeenCalledWith({ where: { partId: 'a' } });
      expect(part.delete).toHaveBeenCalled();
    });

    it('없는 파트면 404', async () => {
      member.count.mockResolvedValue(0);
      part.delete.mockRejectedValue(knownError('P2025'));
      await expect(service.remove('x')).rejects.toMatchObject({ status: 404 });
    });

    it('확인 직후 단원이 생겨 외래 키에 걸려도 409', async () => {
      member.count.mockResolvedValue(0);
      part.delete.mockRejectedValue(knownError('P2003'));
      await expect(service.remove('a')).rejects.toMatchObject({ status: 409 });
    });
  });

  describe('순서 변경', () => {
    it('새 순서대로 1번부터 다시 매긴다', async () => {
      part.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
      part.update.mockResolvedValue({});
      await service.reorder(['c', 'a', 'b']);
      expect(part.update.mock.calls.map(([arg]) => arg)).toEqual([
        { where: { id: 'c' }, data: { sortOrder: 1 } },
        { where: { id: 'a' }, data: { sortOrder: 2 } },
        { where: { id: 'b' }, data: { sortOrder: 3 } },
      ]);
    });

    it.each([
      ['빠진 파트가 있으면', ['a', 'b']],
      ['모르는 파트가 있으면', ['a', 'b', 'z']],
      ['같은 파트가 두 번 있으면', ['a', 'a', 'b']],
    ])('%s 400 PART_ORDER_MISMATCH', async (_name, ids) => {
      part.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
      await expect(service.reorder(ids)).rejects.toMatchObject({
        status: 400,
        response: expect.objectContaining({ code: 'PART_ORDER_MISMATCH' }),
      });
      expect(part.update).not.toHaveBeenCalled();
    });
  });
});

import { createPartGroupSchema, updatePartGroupSchema } from '@gentle-brothers/shared';
import { Prisma } from '../generated/prisma/client.js';
import { ALLOW_NEW_MEMBER_KEY } from '../common/member-access.decorator.js';
import { ALLOW_PART_LEADER_KEY } from '../common/part-leader.decorator.js';
import { ROLES_KEY } from '../common/roles.decorator.js';
import { PartGroupsController } from './part-groups.controller.js';
import { PartGroupsService } from './part-groups.service.js';

const U1 = '0198f3a2-7b1c-7000-8000-000000000001';
const U2 = '0198f3a2-7b1c-7000-8000-000000000002';
const part = (id: string, name: string, section: string | null, isActive = true) => ({ id, name, section, isActive });
const group = (id: string, name: string, parts: ReturnType<typeof part>[], sortOrder = 1) => ({
  id, name, sortOrder, parts: parts.map((p) => ({ part: p })),
});
const knownError = (code: string) => new Prisma.PrismaClientKnownRequestError('x', { code, clientVersion: '7' });

describe('파트 묶음 입력 검증', () => {
  it('이름과 파트가 있으면 통과하고 이름은 앞뒤 공백을 자른다', () => {
    expect(createPartGroupSchema.parse({ name: ' 목관+호른 ', partIds: [U1] }).name).toBe('목관+호른');
  });
  it('빈 이름, 30자 초과, 빈 파트 목록, 중복 파트는 거절', () => {
    expect(createPartGroupSchema.safeParse({ name: ' ', partIds: [U1] }).success).toBe(false);
    expect(createPartGroupSchema.safeParse({ name: '가'.repeat(31), partIds: [U1] }).success).toBe(false);
    expect(createPartGroupSchema.safeParse({ name: 'a', partIds: [] }).success).toBe(false);
    expect(createPartGroupSchema.safeParse({ name: 'a', partIds: [U1, U1] }).success).toBe(false);
  });
  it('기본 묶음(악기군)과 같은 이름은 거절', () => {
    for (const name of ['현악기', ' 목관악기 ', '금관악기', '퍼커션·피아노', '지휘']) {
      expect(createPartGroupSchema.safeParse({ name, partIds: [U1] }).success).toBe(false);
    }
  });
  it('수정은 보낸 항목만 검사하고 빈 요청은 거절', () => {
    expect(updatePartGroupSchema.safeParse({ name: '새 이름' }).success).toBe(true);
    expect(updatePartGroupSchema.safeParse({ partIds: [U1] }).success).toBe(true);
    expect(updatePartGroupSchema.safeParse({}).success).toBe(false);
  });
});

describe('PartGroupsController', () => {
  it('운영진 이상만', () => {
    expect(Reflect.getMetadata(ROLES_KEY, PartGroupsController)).toBe('STAFF');
    expect(Reflect.getMetadata(ALLOW_PART_LEADER_KEY, PartGroupsController)).toBeUndefined();
    expect(Reflect.getMetadata(ALLOW_NEW_MEMBER_KEY, PartGroupsController)).toBeUndefined();
  });
});

describe('PartGroupsService', () => {
  const partModel = { findMany: vi.fn(), count: vi.fn() };
  const partGroup = {
    findMany: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn(), aggregate: vi.fn(),
  };
  const $transaction = vi.fn();
  const service = new PartGroupsService({ part: partModel, partGroup, $transaction } as never);

  beforeEach(() => {
    vi.resetAllMocks();
    $transaction.mockImplementation((arg: unknown[]) => Promise.all(arg));
  });

  const activeParts = [
    part('f', '플루트', 'WOODWIND'),
    part('h', '호른', 'BRASS'),
    part('c', '첼로', 'STRINGS'),
    part('x', '하프', null),
  ];

  it('기본 묶음은 공개 파트를 악기군 순서로 묶고, 빈 악기군과 악기군 없는 파트는 뺀다', async () => {
    partModel.findMany.mockResolvedValue(activeParts);
    partGroup.findMany.mockResolvedValue([]);
    const { defaults } = await service.list();
    expect(defaults.map((g) => [g.name, g.parts.map((p) => p.name)])).toEqual([
      ['금관악기', ['호른']],
      ['목관악기', ['플루트']],
      ['현악기', ['첼로']],
    ]);
    expect(partModel.findMany.mock.calls[0]![0].where).toEqual({ isActive: true });
  });

  it('파트의 악기군을 바꾸면 다음 조회의 기본 묶음에 바로 반영된다', async () => {
    partGroup.findMany.mockResolvedValue([]);
    partModel.findMany.mockResolvedValue([part('x', '하프', null)]);
    expect((await service.list()).defaults).toEqual([]);
    partModel.findMany.mockResolvedValue([part('x', '하프', 'STRINGS')]);
    expect((await service.list()).defaults[0]).toMatchObject({ name: '현악기' });
  });

  it('선택지는 기본과 직접 만든 묶음을 함께 주고, 직접 만든 묶음의 비공개 파트와 빈 묶음은 뺀다', async () => {
    partModel.findMany.mockResolvedValue([part('f', '플루트', 'WOODWIND')]);
    partGroup.findMany.mockResolvedValue([
      group('g1', '섞음', [part('f', '플루트', 'WOODWIND'), part('z', '트롬본', 'BRASS', false)]),
      group('g2', '비공개만', [part('z', '트롬본', 'BRASS', false)], 2),
    ]);
    await expect(service.options()).resolves.toEqual([
      { key: 'WOODWIND', kind: 'DEFAULT', name: '목관악기', partIds: ['f'] },
      { key: 'g1', kind: 'CUSTOM', name: '섞음', partIds: ['f'] },
    ]);
  });

  it('만들면 맨 뒤 순서로 저장한다', async () => {
    partModel.count.mockResolvedValue(2);
    partGroup.aggregate.mockResolvedValue({ _max: { sortOrder: 3 } });
    partGroup.create.mockResolvedValue(group('g', '새 묶음', [], 4));
    await service.create({ name: '새 묶음', partIds: [U1, U2] });
    expect(partGroup.create.mock.calls[0]![0].data).toEqual({
      name: '새 묶음', sortOrder: 4, parts: { create: [{ partId: U1 }, { partId: U2 }] },
    });
  });

  it('없는 파트를 담으면 400, 저장하지 않는다', async () => {
    partModel.count.mockResolvedValue(1);
    await expect(service.create({ name: 'a', partIds: [U1, U2] })).rejects.toMatchObject({ status: 400 });
    expect(partGroup.create).not.toHaveBeenCalled();
  });

  it('이름이 겹치면 409 PART_GROUP_NAME_TAKEN, 없는 묶음이면 404', async () => {
    partGroup.update.mockRejectedValueOnce(knownError('P2002'));
    const taken = await service.update('g', { name: 'x' }).catch((e) => e);
    expect(taken.getResponse()).toMatchObject({ code: 'PART_GROUP_NAME_TAKEN' });
    partGroup.delete.mockRejectedValueOnce(knownError('P2025'));
    await expect(service.remove('g')).rejects.toMatchObject({ status: 404 });
  });

  it('파트를 바꾸면 통째로 교체하고 이름만 바꾸면 파트는 건드리지 않는다', async () => {
    partModel.count.mockResolvedValue(1);
    partGroup.update.mockResolvedValue(group('g', 'x', []));
    await service.update('g', { partIds: [U1] });
    expect(partGroup.update.mock.calls[0]![0].data.parts).toEqual({ deleteMany: {}, create: [{ partId: U1 }] });
    await service.update('g', { name: 'y' });
    expect(partGroup.update.mock.calls[1]![0].data.parts).toBeUndefined();
  });

  it('순서 변경은 목록이 어긋나면 400, 맞으면 1번부터 매긴다', async () => {
    partGroup.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);
    const error = await service.reorder(['a']).catch((e) => e);
    expect(error.getResponse()).toMatchObject({ code: 'PART_GROUP_ORDER_MISMATCH' });
    await service.reorder(['b', 'a']);
    expect(partGroup.update.mock.calls.map(([a]) => a)).toEqual([
      { where: { id: 'b' }, data: { sortOrder: 1 } },
      { where: { id: 'a' }, data: { sortOrder: 2 } },
    ]);
  });
});

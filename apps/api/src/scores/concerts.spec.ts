import { concertInputSchema, eventInputSchema, pieceInputSchema, Role } from '@gentle-brothers/shared';
import { ROLES_KEY } from '../common/roles.decorator.js';
import { ConcertsController } from './concerts.controller.js';
import { ConcertsService } from './concerts.service.js';

const row = (over: object = {}) => ({
  id: 'c1', name: '제31회', date: new Date('2027-05-15T00:00:00Z'), isCurrent: true,
  pieces: [{ id: 'p1', title: '교향곡', composer: null, half: 1, sortOrder: 1 }, { id: 'p2', title: '서곡', composer: '브람스', half: 1, sortOrder: 2 }],
  ...over,
});

const mocks = () => {
  const concert = { findMany: vi.fn(), findUnique: vi.fn().mockResolvedValue(row()), findFirst: vi.fn(), create: vi.fn().mockResolvedValue(row()), update: vi.fn().mockResolvedValue(row()), updateMany: vi.fn() };
  const piece = { findUnique: vi.fn().mockResolvedValue({ concertId: 'c1', half: 1 }), aggregate: vi.fn().mockResolvedValue({ _max: { sortOrder: 2 } }), create: vi.fn(), update: vi.fn(), delete: vi.fn() };
  const eventPiece = { count: vi.fn().mockResolvedValue(0) };
  const prisma: any = { concert, piece, eventPiece, $transaction: vi.fn((arg) => (typeof arg === 'function' ? arg(prisma) : Promise.all(arg))) };
  return { ...prisma, service: new ConcertsService(prisma) };
};

describe('공연 곡 관리', () => {
  it('운영진 이상만 쓴다', () => {
    expect(Reflect.getMetadata(ROLES_KEY, ConcertsController)).toBe(Role.STAFF);
  });

  it('입력 검증', () => {
    expect(concertInputSchema.safeParse({ name: ' ', date: '2027-05-15', isCurrent: true }).success).toBe(false);
    expect(concertInputSchema.safeParse({ name: '정기', date: '2027-13-01', isCurrent: true }).success).toBe(false);
    expect(pieceInputSchema.parse({ title: '교향곡' }).composer).toBe('');
  });

  it('연습은 아무것도 안 바꾸면 런쓰루, 곡을 고르기로 하면 1곡 이상', () => {
    const base = { title: '연습', type: 'REHEARSAL', startsAt: '2027-01-05T14:00:00+09:00', endsAt: '2027-01-05T18:00:00+09:00', venueId: '0198f3a2-7b1c-7000-8000-000000000001', targetScope: 'ALL' };
    expect(eventInputSchema.parse(base).runThrough).toBe(true);
    expect(eventInputSchema.safeParse({ ...base, runThrough: false }).success).toBe(false);
    expect(eventInputSchema.safeParse({ ...base, type: 'MT', runThrough: false }).success).toBe(true);
  });

  it('준비 중으로 정하면 기존 준비 중 공연을 푼다', async () => {
    const { service, concert } = mocks();
    await service.update('c1', { name: '제31회', date: '2027-05-15', isCurrent: true });
    expect(concert.updateMany).toHaveBeenCalledWith({ where: { isCurrent: true, id: { not: 'c1' } }, data: { isCurrent: false } });
    concert.updateMany.mockClear();
    await service.create({ name: '제32회', date: '2027-11-15', isCurrent: false });
    expect(concert.updateMany).not.toHaveBeenCalled();
  });

  it('곡은 맨 뒤에 붙는다', async () => {
    const { service, piece } = mocks();
    const dto = await service.addPiece('c1', { title: '행진곡', composer: '', half: 2 });
    expect(piece.create.mock.calls[0]![0].data).toMatchObject({ sortOrder: 3, composer: null, half: 2 });
    expect(dto.date).toBe('2027-05-15');
  });

  it('부를 바꾸면 그 부의 맨 뒤로, 그대로면 순서를 유지한다', async () => {
    const { service, piece } = mocks();
    await service.updatePiece('c1', 'p1', { title: '교향곡', composer: '', half: 2 });
    expect(piece.update.mock.calls[0]![0].data).toMatchObject({ half: 2, sortOrder: 3 });
    await service.updatePiece('c1', 'p1', { title: '교향곡', composer: '', half: 1 });
    expect(piece.update.mock.calls[1]![0].data).not.toHaveProperty('sortOrder');
    expect(pieceInputSchema.safeParse({ title: '곡', half: 3 }).success).toBe(false);
  });

  it('일정에 쓰인 곡은 409 PIECE_IN_USE, 안 쓰인 곡은 지운다', async () => {
    const { service, piece, eventPiece } = mocks();
    eventPiece.count.mockResolvedValue(2);
    const error = await service.removePiece('c1', 'p1').catch((e) => e);
    expect(error.getResponse()).toMatchObject({ code: 'PIECE_IN_USE', details: { eventCount: 2 } });
    expect(piece.delete).not.toHaveBeenCalled();
    eventPiece.count.mockResolvedValue(0);
    await service.removePiece('c1', 'p1');
    expect(piece.delete).toHaveBeenCalled();
  });

  it('다른 공연의 곡은 404, 순서는 전체 곡을 보내야 한다', async () => {
    const { service, piece } = mocks();
    await expect(service.removePiece('c9', 'p1')).rejects.toMatchObject({ status: 404 });
    await expect(service.reorder('c1', [{ id: 'p1', half: 1 }])).rejects.toMatchObject({ status: 400 });
    await service.reorder('c1', [{ id: 'p2', half: 1 }, { id: 'p1', half: 2 }]);
    expect(piece.update.mock.calls[0]![0]).toEqual({ where: { id: 'p2' }, data: { half: 1, sortOrder: 1 } });
  });
});

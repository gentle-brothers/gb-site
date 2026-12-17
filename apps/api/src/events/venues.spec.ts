import { createVenueSchema, updateVenueSchema } from '@gentle-brothers/shared';
import { ALLOW_NEW_MEMBER_KEY, ALLOW_PENDING_KEY } from '../common/member-access.decorator.js';
import { ALLOW_PART_LEADER_KEY } from '../common/part-leader.decorator.js';
import { ROLES_KEY } from '../common/roles.decorator.js';
import { VenuesController } from './venues.controller.js';
import { VenuesService } from './venues.service.js';

const valid = { name: '합주실', address: '서울 마포구 월드컵북로 1', lat: 37.5665, lng: 126.978, radiusM: 500 };

describe('장소 입력 검증', () => {
  it('반경을 빼면 기본 500m', () => {
    const { radiusM: _omit, ...rest } = valid;
    const parsed = createVenueSchema.parse(rest);
    expect(parsed.radiusM).toBe(500);
  });

  it('반경은 100 ~ 2000 정수', () => {
    for (const ok of [100, 500, 2000]) expect(createVenueSchema.safeParse({ ...valid, radiusM: ok }).success).toBe(true);
    for (const bad of [99, 2001, 0, -5, 150.5]) expect(createVenueSchema.safeParse({ ...valid, radiusM: bad }).success).toBe(false);
  });

  it('이름과 주소는 비어 있으면 거절하고 앞뒤 공백은 자른다', () => {
    expect(createVenueSchema.safeParse({ ...valid, name: '  ' }).success).toBe(false);
    expect(createVenueSchema.safeParse({ ...valid, address: '' }).success).toBe(false);
    expect(createVenueSchema.parse({ ...valid, name: ' 합주실 ' }).name).toBe('합주실');
  });

  it('좌표는 위도 -90~90, 경도 -180~180이고 숫자여야 한다', () => {
    expect(createVenueSchema.safeParse({ ...valid, lat: 91 }).success).toBe(false);
    expect(createVenueSchema.safeParse({ ...valid, lng: 181 }).success).toBe(false);
    expect(createVenueSchema.safeParse({ ...valid, lat: '37.5' }).success).toBe(false);
    const { lat: _lat, ...noLat } = valid;
    expect(createVenueSchema.safeParse(noLat).success).toBe(false);
  });

  it('수정은 보낸 항목만 검사하고 빈 요청, 위도 또는 경도 단독은 거절한다', () => {
    expect(updateVenueSchema.safeParse({ isActive: false }).success).toBe(true);
    expect(updateVenueSchema.safeParse({ radiusM: 800 }).success).toBe(true);
    expect(updateVenueSchema.safeParse({}).success).toBe(false);
    expect(updateVenueSchema.safeParse({ lat: 37.5 }).success).toBe(false);
    expect(updateVenueSchema.safeParse({ lat: 37.5, lng: 127 }).success).toBe(true);
    expect(updateVenueSchema.safeParse({ radiusM: 50 }).success).toBe(false);
  });
});

describe('VenuesController', () => {
  it('운영진 이상만 쓰고 파트장, 신입, 승인 대기에게는 열지 않는다', () => {
    expect(Reflect.getMetadata(ROLES_KEY, VenuesController)).toBe('STAFF');
    expect(Reflect.getMetadata(ALLOW_PART_LEADER_KEY, VenuesController)).toBeUndefined();
    expect(Reflect.getMetadata(ALLOW_NEW_MEMBER_KEY, VenuesController)).toBeUndefined();
    expect(Reflect.getMetadata(ALLOW_PENDING_KEY, VenuesController)).toBeUndefined();
  });

  it('삭제 API가 없다 (장소는 비활성화만 한다)', () => {
    expect(Reflect.has(VenuesController.prototype, 'remove')).toBe(false);
    expect(Reflect.has(VenuesController.prototype, 'delete')).toBe(false);
  });
});

describe('VenuesService', () => {
  const venue = { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() };
  const service = new VenuesService({ venue } as never);
  const row = (over: Record<string, unknown> = {}) => ({
    id: 'v1', name: '합주실', address: '서울', lat: 37.5, lng: 127, radiusM: 500, isActive: true,
    createdAt: new Date(), updatedAt: new Date(), _count: { events: 2 }, events: [], isOneOff: false, ...over,
  });
  beforeEach(() => vi.resetAllMocks());

  it('목록은 비활성 장소도 포함하고 사용 중인 장소가 먼저, 일정 수를 함께 준다', async () => {
    venue.findMany.mockResolvedValue([row(), row({ id: 'v2', isActive: false, _count: { events: 0 } })]);
    const items = await service.list();
    expect(items.map((v) => [v.id, v.isActive, v.eventCount])).toEqual([['v1', true, 2], ['v2', false, 0]]);
    const args = venue.findMany.mock.calls[0]![0];
    expect(args.where).toBeUndefined();
    expect(args.orderBy).toEqual([{ isActive: 'desc' }, { name: 'asc' }]);
  });

  it('일정 선택지에는 비활성 장소가 나오지 않는다', async () => {
    venue.findMany.mockResolvedValue([row()]);
    const items = await service.options();
    expect(venue.findMany.mock.calls[0]![0].where).toEqual({ isActive: true, isOneOff: false });
    expect(items[0]).toEqual({ id: 'v1', name: '합주실', address: '서울', lat: 37.5, lng: 127, radiusM: 500 });
  });

  it('저장하면 위도, 경도, 반경이 그대로 저장된다', async () => {
    venue.create.mockResolvedValue(row({ lat: 37.5665, lng: 126.978, radiusM: 700, _count: { events: 0 } }));
    const saved = await service.create({ ...valid, radiusM: 700 });
    expect(venue.create.mock.calls[0]![0].data).toEqual({
      name: '합주실', address: valid.address, lat: 37.5665, lng: 126.978, radiusM: 700, isOneOff: false,
    });
    expect(saved).toMatchObject({ lat: 37.5665, lng: 126.978, radiusM: 700, eventCount: 0 });
  });

  it('없는 장소를 고치면 404', async () => {
    venue.findUnique.mockResolvedValue(null);
    await expect(service.update('x', { isActive: false })).rejects.toMatchObject({ status: 404 });
    expect(venue.update).not.toHaveBeenCalled();
  });

  it('비활성화는 isActive만 바꾸고 일정에 쓰인 장소도 지우지 않는다', async () => {
    venue.findUnique.mockResolvedValue({ id: 'v1' });
    venue.update.mockResolvedValue(row({ isActive: false }));
    const saved = await service.update('v1', { isActive: false });
    expect(saved.isActive).toBe(false);
    expect(venue.update.mock.calls[0]![0].data).toMatchObject({ isActive: false });
  });
});

import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateVenueRequest,
  UpdateVenueRequest,
  VenueOption,
  VenueSummary,
} from '@gentle-brothers/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

type VenueRow = Prisma.VenueGetPayload<{ include: typeof withCount }>;

const toSummary = (row: VenueRow): VenueSummary => ({
  id: row.id,
  name: row.name,
  address: row.address,
  lat: row.lat,
  lng: row.lng,
  radiusM: row.radiusM,
  isActive: row.isActive,
  isOneOff: row.isOneOff,
  lastEventTitle: row.events[0]?.title ?? null,
  eventCount: row._count.events,
});

const withCount = {
  _count: { select: { events: true } },
  events: { select: { title: true }, orderBy: { startsAt: 'desc' }, take: 1 },
} as const;

/**
 * 장소 (ST-03). 위치 기반 출석의 기준점이다.
 * 일정이 장소를 가리키므로 지우지 않는다. 안 쓰는 장소는 isActive=false로 끄고, 꺼진 장소는 일정 선택지에서 빠진다.
 */
@Injectable()
export class VenuesService {
  constructor(private readonly prisma: PrismaService) {}

  /** 장소 관리 목록. 비활성 장소도 포함하고 사용 중인 장소가 먼저 나온다. */
  async list(): Promise<VenueSummary[]> {
    const rows = await this.prisma.venue.findMany({
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      include: withCount,
    });
    return rows.map(toSummary);
  }

  /** 일정 등록의 선택지. 사용 중인 장소만. */
  async options(): Promise<VenueOption[]> {
    const rows = await this.prisma.venue.findMany({
      where: { isActive: true, isOneOff: false },
      orderBy: { name: 'asc' },
    });
    return rows.map(({ id, name, address, lat, lng, radiusM }) => ({
      id,
      name,
      address,
      lat,
      lng,
      radiusM,
    }));
  }

  async create(input: CreateVenueRequest, isOneOff = false): Promise<VenueSummary> {
    const row = await this.prisma.venue.create({
      data: {
        name: input.name,
        address: input.address,
        lat: input.lat,
        lng: input.lng,
        radiusM: input.radiusM,
        isOneOff,
      },
      include: withCount,
    });
    return toSummary(row);
  }

  async update(id: string, input: UpdateVenueRequest): Promise<VenueSummary> {
    const exists = await this.prisma.venue.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('장소를 찾을 수 없어요');
    const row = await this.prisma.venue.update({
      where: { id },
      data: {
        name: input.name,
        address: input.address,
        lat: input.lat,
        lng: input.lng,
        radiusM: input.radiusM,
        isActive: input.isActive,
        isOneOff: input.isOneOff,
      },
      include: withCount,
    });
    return toSummary(row);
  }
}

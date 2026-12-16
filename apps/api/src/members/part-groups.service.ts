import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ApiErrorCode,
  PART_SECTIONS,
  PART_SECTION_LABEL,
  type CreatePartGroupRequest,
  type PartGroupList,
  type PartGroupMember,
  type PartGroupOption,
  type PartGroupSummary,
  type PartSection,
  type UpdatePartGroupRequest,
} from '@gentle-brothers/shared';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const partFields = { id: true, name: true, section: true, isActive: true } as const;

/** 묶음의 파트는 파트 관리의 순서대로 보여 준다. */
const withParts = {
  parts: { include: { part: { select: partFields } }, orderBy: { part: { sortOrder: 'asc' } } },
} as const;

type GroupRow = Prisma.PartGroupGetPayload<{ include: typeof withParts }>;

const toMember = (part: {
  id: string;
  name: string;
  section: string | null;
  isActive: boolean;
}): PartGroupMember => ({
  id: part.id,
  name: part.name,
  section: part.section as PartSection | null,
  isActive: part.isActive,
});

const toSummary = (row: GroupRow): PartGroupSummary => ({
  id: row.id,
  name: row.name,
  sortOrder: row.sortOrder,
  parts: row.parts.map((link) => toMember(link.part)),
});

const nameTaken = () =>
  new ConflictException({
    code: ApiErrorCode.PART_GROUP_NAME_TAKEN,
    message: '이미 있는 묶음 이름이에요',
  });

/**
 * 파트 묶음 (ST-09).
 * 기본 묶음은 `Part.section`(악기군)을 그대로 쓰고 저장하지 않는다. 운영진이 만든 묶음만 DB에 둔다.
 * 일정에는 묶음이 아니라 파트를 펼쳐 저장하므로, 묶음을 고치거나 지워도 이미 만든 일정은 그대로다.
 */
@Injectable()
export class PartGroupsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<PartGroupList> {
    const [parts, groups] = await Promise.all([
      this.prisma.part.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        select: partFields,
      }),
      this.prisma.partGroup.findMany({ orderBy: { sortOrder: 'asc' }, include: withParts }),
    ]);

    // 비어 있는 악기군과 악기군을 정하지 않은 파트는 기본 묶음에 넣지 않는다.
    const defaults = PART_SECTIONS.map((section) => ({
      section,
      name: PART_SECTION_LABEL[section],
      parts: parts.filter((part) => part.section === section).map(toMember),
    })).filter((group) => group.parts.length > 0);

    return { defaults, custom: groups.map(toSummary) };
  }

  /** 일정 대상 선택지. 지금 공개 중인 파트만 담고, 파트가 하나도 없는 묶음은 뺀다. */
  async options(): Promise<PartGroupOption[]> {
    const { defaults, custom } = await this.list();
    return [
      ...defaults.map((group) => ({
        key: group.section,
        kind: 'DEFAULT' as const,
        name: group.name,
        partIds: group.parts.map((part) => part.id),
      })),
      ...custom.map((group) => ({
        key: group.id,
        kind: 'CUSTOM' as const,
        name: group.name,
        partIds: group.parts.filter((part) => part.isActive).map((part) => part.id),
      })),
    ].filter((option) => option.partIds.length > 0);
  }

  async create(input: CreatePartGroupRequest): Promise<PartGroupSummary> {
    await this.assertPartsExist(input.partIds);
    const last = await this.prisma.partGroup.aggregate({ _max: { sortOrder: true } });
    try {
      const row = await this.prisma.partGroup.create({
        data: {
          name: input.name,
          sortOrder: (last._max.sortOrder ?? 0) + 1,
          parts: { create: input.partIds.map((partId) => ({ partId })) },
        },
        include: withParts,
      });
      return toSummary(row);
    } catch (e) {
      throw this.translate(e);
    }
  }

  async update(id: string, input: UpdatePartGroupRequest): Promise<PartGroupSummary> {
    if (input.partIds) await this.assertPartsExist(input.partIds);
    try {
      const row = await this.prisma.partGroup.update({
        where: { id },
        data: {
          name: input.name,
          // 파트 목록은 통째로 바꾼다.
          parts: input.partIds
            ? { deleteMany: {}, create: input.partIds.map((partId) => ({ partId })) }
            : undefined,
        },
        include: withParts,
      });
      return toSummary(row);
    } catch (e) {
      throw this.translate(e);
    }
  }

  async remove(id: string): Promise<void> {
    try {
      await this.prisma.partGroup.delete({ where: { id } });
    } catch (e) {
      throw this.translate(e);
    }
  }

  /** 모든 묶음의 id를 새 순서대로 받아 순서를 다시 매긴다. 목록이 어긋나면 거절한다. */
  async reorder(ids: string[]): Promise<void> {
    const current = await this.prisma.partGroup.findMany({ select: { id: true } });
    const same =
      ids.length === current.length &&
      new Set(ids).size === ids.length &&
      current.every((group) => ids.includes(group.id));
    if (!same) {
      throw new BadRequestException({
        code: ApiErrorCode.PART_GROUP_ORDER_MISMATCH,
        message: '묶음 목록이 바뀌었어요. 새로고침한 뒤 다시 시도해 주세요',
      });
    }
    await this.prisma.$transaction(
      ids.map((id, index) =>
        this.prisma.partGroup.update({ where: { id }, data: { sortOrder: index + 1 } }),
      ),
    );
  }

  private async assertPartsExist(partIds: string[]) {
    const count = await this.prisma.part.count({ where: { id: { in: partIds } } });
    if (count !== partIds.length) {
      throw new BadRequestException('없는 파트가 있어요. 새로고침한 뒤 다시 골라 주세요');
    }
  }

  private translate(e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2002') return nameTaken();
      if (e.code === 'P2025') return new NotFoundException('파트 묶음을 찾을 수 없어요');
    }
    return e;
  }
}

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApiErrorCode,
  MemberStatus,
  type PartOption,
  type PartSection,
  type PartSummary,
  type UpdatePartRequest,
} from '@gentle-brothers/shared';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const isUniqueViolation = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

const nameTaken = () =>
  new ConflictException({
    code: ApiErrorCode.PART_NAME_TAKEN,
    message: '이미 있는 파트 이름이에요',
  });

@Injectable()
export class PartsService {
  constructor(private readonly prisma: PrismaService) {}

  /** 파트 관리 목록. 비공개 파트도 포함한다. */
  async list(): Promise<PartSummary[]> {
    const parts = await this.prisma.part.findMany({
      orderBy: { sortOrder: 'asc' },
      include: {
        _count: {
          select: {
            members: {
              where: { status: { in: [MemberStatus.ACTIVE, MemberStatus.ON_LEAVE] } },
            },
          },
        },
      },
    });
    return parts.map((part) => ({
      id: part.id,
      name: part.name,
      sortOrder: part.sortOrder,
      isActive: part.isActive,
      section: part.section,
      memberCount: part._count.members,
    }));
  }

  /** 가입 신청의 선택지. 공개된 파트만 순서대로 준다. */
  options(): Promise<PartOption[]> {
    return this.prisma.part.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, name: true, section: true },
    });
  }

  /** 맨 뒤 순서의 공개 파트로 만든다. */
  async create(name: string, section?: PartSection | null) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const last = await tx.part.aggregate({ _max: { sortOrder: true } });
        return tx.part.create({
          data: { name, section: section ?? null, sortOrder: (last._max.sortOrder ?? 0) + 1 },
        });
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw nameTaken();
      throw e;
    }
  }

  async update(id: string, changes: UpdatePartRequest) {
    try {
      return await this.prisma.part.update({
        where: { id },
        data: { name: changes.name, isActive: changes.isActive, section: changes.section },
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw nameTaken();
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') {
        throw new NotFoundException('파트를 찾을 수 없어요');
      }
      throw e;
    }
  }

  /** 모든 파트의 id를 새 순서대로 받아 순서를 다시 매긴다. 목록이 어긋나면 거절한다. */
  async reorder(ids: string[]) {
    const current = await this.prisma.part.findMany({ select: { id: true } });
    const same =
      ids.length === current.length &&
      new Set(ids).size === ids.length &&
      current.every((part) => ids.includes(part.id));
    if (!same) {
      throw new BadRequestException({
        code: ApiErrorCode.PART_ORDER_MISMATCH,
        message: '파트 목록이 바뀌었어요. 새로고침한 뒤 다시 시도해 주세요',
      });
    }
    await this.prisma.$transaction(
      ids.map((id, index) =>
        this.prisma.part.update({ where: { id }, data: { sortOrder: index + 1 } }),
      ),
    );
  }
}

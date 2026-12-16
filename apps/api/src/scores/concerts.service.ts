import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ApiErrorCode,
  type ConcertDto,
  type ConcertInput,
  type PieceDto,
  type PieceHalf,
  type PieceInput,
  type PieceOrderInput,
} from '@gentle-brothers/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const pieceOrderBy = [{ half: 'asc' }, { sortOrder: 'asc' }] satisfies Prisma.PieceOrderByWithRelationInput[];
const include = { pieces: { orderBy: pieceOrderBy } } as const;

type ConcertRow = Prisma.ConcertGetPayload<{ include: typeof include }>;

export const toPieceDto = (piece: {
  id: string;
  title: string;
  composer: string | null;
  half: number;
}): PieceDto => ({
  id: piece.id,
  title: piece.title,
  composer: piece.composer ?? '',
  half: piece.half as PieceHalf,
});

const toDto = (row: ConcertRow): ConcertDto => ({
  id: row.id,
  name: row.name,
  date: row.date.toISOString().slice(0, 10),
  isCurrent: row.isCurrent,
  pieces: row.pieces.map(toPieceDto),
});

const fields = (input: ConcertInput) => ({
  name: input.name,
  date: new Date(`${input.date}T00:00:00Z`),
  isCurrent: input.isCurrent,
});

/** 공연과 곡 (ST-13). M5 악보 저장소가 이어서 쓴다. */
@Injectable()
export class ConcertsService {
  constructor(private readonly prisma: PrismaService) {}

  /** 최근 공연이 위에 온다. */
  async list(): Promise<ConcertDto[]> {
    const rows = await this.prisma.concert.findMany({
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      include,
    });
    return rows.map(toDto);
  }

  async get(id: string): Promise<ConcertDto> {
    const row = await this.prisma.concert.findUnique({ where: { id }, include });
    if (!row) throw new NotFoundException('공연을 찾을 수 없어요');
    return toDto(row);
  }

  /** 준비 중인 공연. 없으면 null */
  async current(): Promise<ConcertDto | null> {
    const row = await this.prisma.concert.findFirst({ where: { isCurrent: true }, include });
    return row ? toDto(row) : null;
  }

  async create(input: ConcertInput): Promise<ConcertDto> {
    return this.prisma.$transaction(async (tx) => {
      // 준비 중인 공연은 하나뿐이라, 새로 정하면 기존 것을 먼저 푼다.
      if (input.isCurrent) {
        await tx.concert.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } });
      }
      return toDto(await tx.concert.create({ data: fields(input), include }));
    });
  }

  async update(id: string, input: ConcertInput): Promise<ConcertDto> {
    await this.get(id);
    return this.prisma.$transaction(async (tx) => {
      if (input.isCurrent) {
        await tx.concert.updateMany({
          where: { isCurrent: true, id: { not: id } },
          data: { isCurrent: false },
        });
      }
      return toDto(await tx.concert.update({ where: { id }, data: fields(input), include }));
    });
  }

  /** 곡은 고른 부의 맨 뒤에 붙인다. */
  async addPiece(concertId: string, input: PieceInput): Promise<ConcertDto> {
    await this.get(concertId);
    await this.prisma.piece.create({
      data: {
        concertId,
        title: input.title,
        composer: input.composer || null,
        half: input.half,
        sortOrder: await this.nextOrder(concertId),
      },
    });
    return this.get(concertId);
  }

  async updatePiece(concertId: string, pieceId: string, input: PieceInput): Promise<ConcertDto> {
    const piece = await this.assertPiece(concertId, pieceId);
    await this.prisma.piece.update({
      where: { id: pieceId },
      data: {
        title: input.title,
        composer: input.composer || null,
        half: input.half,
        // 다른 부로 옮기면 그 부의 맨 뒤로 간다.
        ...(piece.half !== input.half && { sortOrder: await this.nextOrder(concertId) }),
      },
    });
    return this.get(concertId);
  }

  async removePiece(concertId: string, pieceId: string): Promise<ConcertDto> {
    await this.assertPiece(concertId, pieceId);
    // 1부와 2부에 모두 고른 곡이 있어 연결 행이 아니라 일정 수를 센다.
    const eventCount = await this.prisma.event.count({ where: { pieces: { some: { pieceId } } } });
    if (eventCount > 0) {
      throw new ConflictException({
        code: ApiErrorCode.PIECE_IN_USE,
        message: `일정 ${eventCount}개에 쓰인 곡이라 지울 수 없어요`,
        details: { eventCount },
      });
    }
    await this.prisma.piece.delete({ where: { id: pieceId } });
    return this.get(concertId);
  }

  async reorder(concertId: string, order: PieceOrderInput['pieces']): Promise<ConcertDto> {
    const { pieces } = await this.get(concertId);
    const known = new Set(pieces.map((piece) => piece.id));
    if (order.length !== known.size || !order.every((piece) => known.has(piece.id))) {
      throw new BadRequestException('곡 목록이 바뀌었어요. 새로고침한 뒤 다시 시도해 주세요');
    }
    await this.prisma.$transaction(
      order.map(({ id, half }, index) =>
        this.prisma.piece.update({ where: { id }, data: { half, sortOrder: index + 1 } }),
      ),
    );
    return this.get(concertId);
  }

  private async nextOrder(concertId: string) {
    const last = await this.prisma.piece.aggregate({
      where: { concertId },
      _max: { sortOrder: true },
    });
    return (last._max.sortOrder ?? 0) + 1;
  }

  private async assertPiece(concertId: string, pieceId: string) {
    const piece = await this.prisma.piece.findUnique({
      where: { id: pieceId },
      select: { concertId: true, half: true },
    });
    if (piece?.concertId !== concertId) throw new NotFoundException('곡을 찾을 수 없어요');
    return piece;
  }
}

import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import {
  concertInputSchema,
  pieceInputSchema,
  pieceOrderSchema,
  Role,
  type ConcertInput,
  type PieceInput,
  type PieceOrderInput,
} from '@gentle-brothers/shared';
import { Roles } from '../common/roles.decorator.js';
import { ConcertsService } from './concerts.service.js';

/**
 * 공연 곡 관리 (ST-13). 운영진 이상만 쓴다. 일정 화면은 연습곡을 /events/form-options로 받는다.
 * 공연 삭제는 없다. 곡은 일정에 쓰이지 않았을 때만 지운다.
 */
@Roles(Role.STAFF)
@Controller('concerts')
export class ConcertsController {
  constructor(private readonly concerts: ConcertsService) {}

  @Get()
  async list() {
    return { items: await this.concerts.list() };
  }

  @Post()
  create(@Body({ schema: concertInputSchema }) body: ConcertInput) {
    return this.concerts.create(body);
  }

  @Put(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: concertInputSchema }) body: ConcertInput,
  ) {
    return this.concerts.update(id, body);
  }

  @Post(':id/pieces')
  addPiece(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: pieceInputSchema }) body: PieceInput,
  ) {
    return this.concerts.addPiece(id, body);
  }

  /** :pieceId 경로보다 먼저 선언한다. */
  @Put(':id/pieces/order')
  reorder(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: pieceOrderSchema }) body: PieceOrderInput,
  ) {
    return this.concerts.reorder(id, body.pieces);
  }

  @Put(':id/pieces/:pieceId')
  updatePiece(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('pieceId', ParseUUIDPipe) pieceId: string,
    @Body({ schema: pieceInputSchema }) body: PieceInput,
  ) {
    return this.concerts.updatePiece(id, pieceId, body);
  }

  @Delete(':id/pieces/:pieceId')
  removePiece(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('pieceId', ParseUUIDPipe) pieceId: string,
  ) {
    return this.concerts.removePiece(id, pieceId);
  }
}

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import {
  createPartSchema,
  reorderPartsSchema,
  Role,
  updatePartSchema,
  type CreatePartRequest,
  type ReorderPartsRequest,
  type UpdatePartRequest,
} from '@gentle-brothers/shared';
import { AllowNewMember, AllowPending } from '../common/member-access.decorator.js';
import { Roles } from '../common/roles.decorator.js';
import { PartsService } from './parts.service.js';

@Controller('parts')
export class PartsController {
  constructor(private readonly parts: PartsService) {}

  /** 가입 신청 화면의 선택지. 승인 전 신청자도 불러야 하므로 로그인만 하면 된다. */
  @Get('options')
  @AllowPending()
  @AllowNewMember()
  async options() {
    return { items: await this.parts.options() };
  }

  @Get()
  @Roles(Role.STAFF)
  async list() {
    return { items: await this.parts.list() };
  }

  @Post()
  @Roles(Role.STAFF)
  create(@Body({ schema: createPartSchema }) body: CreatePartRequest) {
    return this.parts.create(body.name, body.section, body.abbreviation);
  }

  /** 순서 변경은 :id 경로보다 먼저 선언해 경로가 겹치지 않게 한다. */
  @Put('order')
  @Roles(Role.STAFF)
  @HttpCode(204)
  async reorder(@Body({ schema: reorderPartsSchema }) body: ReorderPartsRequest) {
    await this.parts.reorder(body.ids);
  }

  @Patch(':id')
  @Roles(Role.STAFF)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updatePartSchema }) body: UpdatePartRequest,
  ) {
    return this.parts.update(id, body);
  }

  @Delete(':id')
  @Roles(Role.STAFF)
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.parts.remove(id);
  }
}

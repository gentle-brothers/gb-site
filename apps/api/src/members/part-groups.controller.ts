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
  createPartGroupSchema,
  reorderPartGroupsSchema,
  Role,
  updatePartGroupSchema,
  type CreatePartGroupRequest,
  type ReorderPartGroupsRequest,
  type UpdatePartGroupRequest,
} from '@gentle-brothers/shared';
import { Roles } from '../common/roles.decorator.js';
import { PartGroupsService } from './part-groups.service.js';

/** 파트 묶음 (ST-09). 일정을 만드는 운영진만 쓴다. */
@Roles(Role.STAFF)
@Controller('part-groups')
export class PartGroupsController {
  constructor(private readonly groups: PartGroupsService) {}

  @Get()
  list() {
    return this.groups.list();
  }

  /** 일정 대상 선택지(기본 묶음 + 직접 만든 묶음). :id 경로보다 먼저 선언한다. */
  @Get('options')
  async options() {
    return { items: await this.groups.options() };
  }

  @Post()
  create(@Body({ schema: createPartGroupSchema }) body: CreatePartGroupRequest) {
    return this.groups.create(body);
  }

  @Put('order')
  @HttpCode(204)
  async reorder(@Body({ schema: reorderPartGroupsSchema }) body: ReorderPartGroupsRequest) {
    await this.groups.reorder(body.ids);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updatePartGroupSchema }) body: UpdatePartGroupRequest,
  ) {
    return this.groups.update(id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.groups.remove(id);
  }
}

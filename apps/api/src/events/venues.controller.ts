import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import {
  createVenueSchema,
  Role,
  updateVenueSchema,
  type CreateVenueRequest,
  type UpdateVenueRequest,
} from '@gentle-brothers/shared';
import { Roles } from '../common/roles.decorator.js';
import { VenuesService } from './venues.service.js';

/**
 * 장소 관리 (ST-03). 운영진 이상만 쓴다.
 * 삭제 API는 없다. 일정이 장소를 가리키므로 PATCH로 isActive=false를 보내 끈다.
 */
@Roles(Role.STAFF)
@Controller('venues')
export class VenuesController {
  constructor(private readonly venues: VenuesService) {}

  @Get()
  async list() {
    return { items: await this.venues.list() };
  }

  /** 일정 등록 화면의 선택지(사용 중인 장소만). :id 경로보다 먼저 선언한다. */
  @Get('options')
  async options() {
    return { items: await this.venues.options() };
  }

  @Post()
  create(@Body({ schema: createVenueSchema }) body: CreateVenueRequest) {
    return this.venues.create(body);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateVenueSchema }) body: UpdateVenueRequest,
  ) {
    return this.venues.update(id, body);
  }
}

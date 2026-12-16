import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import {
  eventBulkSchema,
  eventInputSchema,
  eventListQuerySchema,
  type EventBulkInput,
  type EventInput,
  type EventListQuery,
} from '@gentle-brothers/shared';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { AllowNewMember } from '../common/member-access.decorator.js';
import { EventsService } from './events.service.js';

/**
 * 일정 (ST-04). 직책에 따라 할 수 있는 일이 달라서 @Roles를 두지 않고 서비스에서 검사한다(event-access.ts).
 * 승인 대기 단원은 가드에서 막힌다. 신입은 목록과 상세(연습만)에만 들어올 수 있다.
 */
@Controller('events')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Get('form-options')
  formOptions(@CurrentUser() user: AuthUser) {
    return this.events.formOptions(user);
  }

  /** 신입도 연습 일정은 본다. 연습만 보이게 거르는 것은 서비스가 한다. */
  @Get()
  @AllowNewMember()
  list(@CurrentUser() user: AuthUser, @Query({ schema: eventListQuerySchema }) query: EventListQuery) {
    return this.events.list(user, query);
  }

  @Get(':id')
  @AllowNewMember()
  detail(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.events.detail(user, id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: eventInputSchema }) body: EventInput) {
    return this.events.create(user, body);
  }

  /** 연습 일괄 등록 */
  @Post('bulk')
  async createMany(
    @CurrentUser() user: AuthUser,
    @Body({ schema: eventBulkSchema }) body: EventBulkInput,
  ) {
    return { items: await this.events.createMany(user, body.events) };
  }

  @Put(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: eventInputSchema }) body: EventInput,
  ) {
    return this.events.update(user, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.events.remove(user, id);
  }
}

import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { attendanceOverrideSchema, Role, type AttendanceOverrideInput } from '@gentle-brothers/shared';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { Roles } from '../common/roles.decorator.js';
import { PromotionsService } from '../members/promotions.service.js';
import { AttendanceOverrideService } from './attendance-override.service.js';

/** 운영진의 출석 수정 (ST-05) */
@Roles(Role.STAFF)
@Controller('events/:eventId/attendance/:memberId')
export class AttendanceOverrideController {
  constructor(
    private readonly overrides: AttendanceOverrideService,
    private readonly promotions: PromotionsService,
  ) {}

  @Get()
  get(@Param('eventId', ParseUUIDPipe) eventId: string, @Param('memberId', ParseUUIDPipe) memberId: string) {
    return this.overrides.get(eventId, memberId);
  }

  @Put()
  @HttpCode(204)
  async save(
    @CurrentUser() user: AuthUser,
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body({ schema: attendanceOverrideSchema }) body: AttendanceOverrideInput,
  ) {
    await this.overrides.save(user, eventId, memberId, body);
    await this.promotions.check(memberId);
  }
}

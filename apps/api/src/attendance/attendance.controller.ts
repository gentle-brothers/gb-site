import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { checkLocationSchema, type CheckLocationInput } from '@gentle-brothers/shared';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { AllowNewMember } from '../common/member-access.decorator.js';
import { AttendanceService } from './attendance.service.js';

/** 위치 기반 입장, 퇴장 (ATT-01). 신입은 연습에만 들어올 수 있고, 그 검사는 서비스가 한다. */
@Controller('events/:id')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Post('check-in')
  @HttpCode(200)
  @AllowNewMember()
  checkIn(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: checkLocationSchema }) body: CheckLocationInput,
  ) {
    return this.attendance.checkIn(user, id, body);
  }

  @Post('check-out')
  @HttpCode(200)
  @AllowNewMember()
  checkOut(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: checkLocationSchema }) body: CheckLocationInput,
  ) {
    return this.attendance.checkOut(user, id, body);
  }
}

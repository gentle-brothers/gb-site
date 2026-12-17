import { Controller, Get, Query } from '@nestjs/common';
import { myAttendanceQuerySchema, type MyAttendanceQuery } from '@gentle-brothers/shared';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { AllowNewMember } from '../common/member-access.decorator.js';
import { AttendanceHistoryService } from './attendance-history.service.js';

/** 내 출석 기록과 점수 (ATT-03) */
@Controller('attendance')
export class AttendanceHistoryController {
  constructor(private readonly history: AttendanceHistoryService) {}

  @Get('me')
  @AllowNewMember()
  mine(@CurrentUser() user: AuthUser, @Query({ schema: myAttendanceQuerySchema }) query: MyAttendanceQuery) {
    return this.history.mine(user, query.year);
  }
}

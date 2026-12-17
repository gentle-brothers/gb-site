import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { AttendanceRosterService } from './attendance-roster.service.js';

/** 모임별 출석 현황 (ST-05). 파트 일정은 파트 담당도 보므로 @Roles 대신 서비스에서 검사한다(event-access.ts). */
@Controller('events')
export class AttendanceRosterController {
  constructor(private readonly roster: AttendanceRosterService) {}

  @Get(':id/attendance')
  find(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.roster.find(user, id);
  }
}

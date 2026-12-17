import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  attendanceRequestSchema,
  checkLocationSchema,
  type AttendanceRequestInput,
  type CheckLocationInput,
} from '@gentle-brothers/shared';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { AllowNewMember } from '../common/member-access.decorator.js';
import { PromotionsService } from '../members/promotions.service.js';
import { AttendanceRequestNoticeService } from './attendance-request-notice.service.js';
import { AttendanceService } from './attendance.service.js';

/** 위치 기반 입장, 퇴장 (ATT-01). 신입은 연습에만 들어올 수 있고, 그 검사는 서비스가 한다. */
@Controller('events/:id')
export class AttendanceController {
  constructor(
    private readonly attendance: AttendanceService,
    private readonly notices: AttendanceRequestNoticeService,
    private readonly promotions: PromotionsService,
  ) {}

  /** 임시 출석 신청. 응답은 알림을 받을 파트장이 있는지 */
  @Post('attendance-request')
  @AllowNewMember()
  async request(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: attendanceRequestSchema }) body: AttendanceRequestInput,
  ) {
    const requestId = await this.attendance.request(user, id, body);
    return this.notices.requested(user, requestId);
  }

  @Post('check-in')
  @HttpCode(200)
  @AllowNewMember()
  async checkIn(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: checkLocationSchema }) body: CheckLocationInput,
  ) {
    const result = await this.attendance.checkIn(user, id, body);
    await this.promotions.check(user.id);
    return result;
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

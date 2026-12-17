import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Role } from '@gentle-brothers/shared';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { AllowPartLeader } from '../common/part-leader.decorator.js';
import { Roles } from '../common/roles.decorator.js';
import { PromotionsService } from '../members/promotions.service.js';
import { AttendanceApprovalService } from './attendance-approval.service.js';

/** 운영진과 파트장. 파트장의 파트 범위는 서비스에서 거른다. */
@Roles(Role.STAFF)
@AllowPartLeader()
@Controller('attendance-requests')
export class AttendanceApprovalController {
  constructor(
    private readonly approvals: AttendanceApprovalService,
    private readonly promotions: PromotionsService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.approvals.list(user);
  }

  @Post(':id/approve')
  @HttpCode(204)
  async approve(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.promotions.check(await this.approvals.decide(user, id, 'APPROVED'));
  }

  @Post(':id/reject')
  @HttpCode(204)
  async reject(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.approvals.decide(user, id, 'REJECTED');
  }
}

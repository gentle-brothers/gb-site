import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  approveMemberSchema,
  approvalListQuerySchema,
  mergeMemberSchema,
  mergeTargetQuerySchema,
  rejectMemberSchema,
  Role,
  type ApproveMemberRequest,
  type MergeMemberRequest,
  type RejectMemberRequest,
} from '@gentle-brothers/shared';
import type { z } from 'zod';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { Roles } from '../common/roles.decorator.js';
import { ApprovalsService } from './approvals.service.js';
import { SignupNoticeService } from './signup-notice.service.js';

/** 가입 승인 (ST-01). 운영진 이상만 쓴다. 파트장 권한은 여기서 쓰지 않는다. */
@Roles(Role.STAFF)
@Controller('approvals')
export class ApprovalsController {
  constructor(
    private readonly approvals: ApprovalsService,
    private readonly notices: SignupNoticeService,
  ) {}

  @Get()
  list(@Query({ schema: approvalListQuerySchema }) query: z.infer<typeof approvalListQuerySchema>) {
    return this.approvals.list(query.tab);
  }

  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.approvals.detail(id);
  }

  @Get(':id/merge-targets')
  async mergeTargets(
    @Param('id', ParseUUIDPipe) id: string,
    @Query({ schema: mergeTargetQuerySchema }) query: z.infer<typeof mergeTargetQuerySchema>,
  ) {
    return { items: await this.approvals.searchTargets(id, query.q) };
  }

  @Post(':id/approve')
  @HttpCode(204)
  async approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body({ schema: approveMemberSchema }) body: ApproveMemberRequest,
  ) {
    await this.notices.decided(await this.approvals.approve(id, user.id, body.joinedYear));
  }

  @Post(':id/merge')
  @HttpCode(204)
  async merge(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body({ schema: mergeMemberSchema }) body: MergeMemberRequest,
  ) {
    await this.notices.decided(await this.approvals.merge(id, user.id, body.targetMemberId, body.replaceExisting));
  }

  @Post(':id/reject')
  @HttpCode(204)
  async reject(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body({ schema: rejectMemberSchema }) body: RejectMemberRequest,
  ) {
    await this.notices.decided(await this.approvals.reject(id, user.id, body.reason));
  }

  @Post(':id/undo')
  @HttpCode(204)
  async undo(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    await this.notices.decided(await this.approvals.undo(id, user.id));
  }
}

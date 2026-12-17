import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  changeMemberStatusSchema,
  memberListQuerySchema,
  Role,
  updateMemberSchema,
  type ChangeMemberStatusRequest,
  type MemberListQuery,
} from '@gentle-brothers/shared';
import type { z } from 'zod';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { Roles } from '../common/roles.decorator.js';
import { MemberManagementService } from './member-management.service.js';

/**
 * 단원 관리 (ST-02). 운영진 이상만 쓰고, 앱 권한(role)은 여기서 바꿀 수 없다(관리자 전용 AD-01).
 * `members/registrations`(단원 등록)가 먼저 등록돼 있어 `:id`와 겹치지 않는다.
 */
@Roles(Role.STAFF)
@Controller('members')
export class MembersController {
  constructor(private readonly members: MemberManagementService) {}

  @Get()
  list(@Query({ schema: memberListQuerySchema }) query: MemberListQuery) {
    return this.members.list(query);
  }

  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.members.detail(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body({ schema: updateMemberSchema }) body: z.output<typeof updateMemberSchema>,
  ) {
    return this.members.update(id, user.id, body);
  }

  @Post(':id/status')
  changeStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: changeMemberStatusSchema }) body: ChangeMemberStatusRequest,
  ) {
    return this.members.changeStatus(id, user.id, body);
  }

  @Delete(':id/auth-accounts/:accountId')
  unlink(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.members.unlinkAccount(id, accountId, user.id);
  }
}

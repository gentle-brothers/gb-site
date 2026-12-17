import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { inviteBulkSchema, inviteMemberSchema, registerMemberSchema, Role, todayKst } from '@gentle-brothers/shared';
import type { z } from 'zod';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { Roles } from '../common/roles.decorator.js';
import { InvitesService } from './invites.service.js';
import { RegistrationService } from './registration.service.js';

/** 단원 초대 코드. 운영진 이상만 쓴다. */
@Roles(Role.STAFF)
@Controller('invites')
export class InvitesController {
  constructor(
    private readonly invites: InvitesService,
    private readonly registration: RegistrationService,
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    return { items: await this.invites.list(user) };
  }

  /** 이름과 파트만으로 새 단원을 등록하고 코드를 발급한다. 입단년월은 이번 달이다. */
  @Post('members')
  invite(
    @CurrentUser() user: AuthUser,
    @Body({ schema: inviteMemberSchema }) body: z.infer<typeof inviteMemberSchema>,
  ) {
    const today = todayKst();
    return this.registration.register(
      user.id,
      registerMemberSchema.parse({
        ...body,
        joinedYear: Number(today.slice(0, 4)),
        joinedMonth: Number(today.slice(5, 7)),
      }),
    );
  }

  /** 여러 명을 등록하고 7일 코드를 만든다. */
  @Post('members/bulk')
  @HttpCode(200)
  inviteMany(
    @CurrentUser() user: AuthUser,
    @Body({ schema: inviteBulkSchema }) body: z.output<typeof inviteBulkSchema>,
  ) {
    return this.registration.inviteBulk(user.id, body);
  }

  /** 코드가 없는 기존 단원에게 발급 */
  @Post('bulk')
  @HttpCode(200)
  bulk(@CurrentUser() user: AuthUser) {
    return this.invites.issueMissing(user);
  }

  @Post(':memberId')
  issue(@CurrentUser() user: AuthUser, @Param('memberId', ParseUUIDPipe) memberId: string) {
    return this.invites.issue(user, memberId);
  }
}

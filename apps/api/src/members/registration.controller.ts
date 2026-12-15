import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import {
  bulkRegisterSchema,
  duplicateQuerySchema,
  registerMemberSchema,
  Role,
} from '@gentle-brothers/shared';
import type { z } from 'zod';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { Roles } from '../common/roles.decorator.js';
import { RegistrationService } from './registration.service.js';

/** 단원 등록 (ST-11, ST-12). 운영진 이상만 쓴다. */
@Roles(Role.STAFF)
@Controller('members/registrations')
export class RegistrationController {
  constructor(private readonly registration: RegistrationService) {}

  /** 같은 이름과 파트의 기존 단원. 등록 전에 "확인"할 때 쓴다. */
  @Get('duplicates')
  async duplicates(@Query({ schema: duplicateQuerySchema }) query: z.infer<typeof duplicateQuerySchema>) {
    return { items: await this.registration.findDuplicates(query.name, query.partId) };
  }

  @Post()
  register(
    @CurrentUser() user: AuthUser,
    @Body({ schema: registerMemberSchema }) body: z.infer<typeof registerMemberSchema>,
  ) {
    return this.registration.register(user.id, body);
  }

  @Post('bulk')
  @HttpCode(200)
  bulk(
    @CurrentUser() user: AuthUser,
    @Body({ schema: bulkRegisterSchema }) body: z.infer<typeof bulkRegisterSchema>,
  ) {
    return this.registration.bulk(user.id, body);
  }
}

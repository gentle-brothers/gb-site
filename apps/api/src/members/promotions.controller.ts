import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Role } from '@gentle-brothers/shared';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { Roles } from '../common/roles.decorator.js';
import { PromotionsService } from './promotions.service.js';

@Roles(Role.STAFF)
@Controller('promotions')
export class PromotionsController {
  constructor(private readonly promotions: PromotionsService) {}

  @Get()
  list() {
    return this.promotions.list();
  }

  @Post(':memberId/approve')
  @HttpCode(204)
  approve(@CurrentUser() user: AuthUser, @Param('memberId', ParseUUIDPipe) memberId: string) {
    return this.promotions.approve(memberId, user.id);
  }

  @Post(':memberId/defer')
  @HttpCode(204)
  defer(@Param('memberId', ParseUUIDPipe) memberId: string) {
    return this.promotions.defer(memberId);
  }
}

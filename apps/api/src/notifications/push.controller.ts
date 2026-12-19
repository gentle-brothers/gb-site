import { Body, Controller, Delete, Get, Headers, HttpCode, Post, Put } from '@nestjs/common';
import {
  notificationPreferenceSchema,
  pushEndpointSchema,
  pushSubscriptionSchema,
  type NotificationPreferenceDto,
  type PushEndpointInput,
  type PushSubscriptionInput,
} from '@gentle-brothers/shared';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { AllowNewMember } from '../common/member-access.decorator.js';
import { PushService } from './push.service.js';

/** 내 기기의 알림 (ME-02). 가입 승인 알림을 받으려면 승인 전에도 구독해야 한다. */
@AllowNewMember()
@Controller('push')
export class PushController {
  constructor(private readonly push: PushService) {}

  @Get('public-key')
  publicKey() {
    return this.push.publicKey();
  }

  @Get('preferences')
  preference(@CurrentUser() user: AuthUser) {
    return this.push.preference(user.id);
  }

  @Put('preferences')
  setPreference(
    @CurrentUser() user: AuthUser,
    @Body({ schema: notificationPreferenceSchema }) body: NotificationPreferenceDto,
  ) {
    return this.push.setPreference(user.id, body);
  }

  @Put('subscription')
  @HttpCode(204)
  subscribe(
    @CurrentUser() user: AuthUser,
    @Body({ schema: pushSubscriptionSchema }) body: PushSubscriptionInput,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.push.subscribe(user.id, body, userAgent);
  }

  @Delete('subscription')
  @HttpCode(204)
  unsubscribe(@CurrentUser() user: AuthUser, @Body({ schema: pushEndpointSchema }) body: PushEndpointInput) {
    return this.push.unsubscribe(user.id, body.endpoint);
  }

  @Post('test')
  @HttpCode(204)
  test(@CurrentUser() user: AuthUser, @Body({ schema: pushEndpointSchema }) body: PushEndpointInput) {
    return this.push.sendTest(user.id, body.endpoint);
  }
}

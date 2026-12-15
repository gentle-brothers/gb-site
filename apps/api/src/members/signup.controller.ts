import { Body, Controller, Get, Put } from '@nestjs/common';
import { signupRequestSchema, type SignupRequest } from '@gentle-brothers/shared';
import { CurrentUser, type AuthUser } from '../common/current-user.decorator.js';
import { AllowPending } from '../common/member-access.decorator.js';
import { SignupService } from './signup.service.js';

/** 승인 전 신청자만 쓰는 API. 승인 뒤(신입 포함)에는 쓸 일이 없어 신입 허용 목록에 넣지 않는다. */
@AllowPending()
@Controller('signup')
export class SignupController {
  constructor(private readonly signup: SignupService) {}

  @Get()
  getMine(@CurrentUser() user: AuthUser) {
    return this.signup.getMine(user.id);
  }

  /** 신청, 승인 전 수정, 반려 뒤 재신청이 모두 이 요청이다. */
  @Put()
  submit(
    @CurrentUser() user: AuthUser,
    @Body({ schema: signupRequestSchema }) body: SignupRequest,
  ) {
    return this.signup.submit(user.id, body);
  }
}

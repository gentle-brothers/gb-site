import { Module } from '@nestjs/common';
import { MembersService } from './members.service.js';
import { PhoneCipher } from '../common/phone-cipher.js';
import { ApprovalsController } from './approvals.controller.js';
import { ApprovalsService } from './approvals.service.js';
import { MemberActivityService } from './member-activity.service.js';
import { PartsController } from './parts.controller.js';
import { PartsService } from './parts.service.js';
import { SignupController } from './signup.controller.js';
import { SignupService } from './signup.service.js';

@Module({
  controllers: [PartsController, SignupController, ApprovalsController],
  providers: [
    MembersService,
    PartsService,
    SignupService,
    ApprovalsService,
    MemberActivityService,
    PhoneCipher,
  ],
  exports: [MembersService],
})
export class MembersModule {}

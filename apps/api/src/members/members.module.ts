import { Module } from '@nestjs/common';
import { MembersService } from './members.service.js';
import { PhoneCipher } from '../common/phone-cipher.js';
import { ApprovalsController } from './approvals.controller.js';
import { ApprovalsService } from './approvals.service.js';
import { MemberManagementService } from './member-management.service.js';
import { MembersController } from './members.controller.js';
import { MemberActivityService } from './member-activity.service.js';
import { PartGroupsController } from './part-groups.controller.js';
import { PartGroupsService } from './part-groups.service.js';
import { PartsController } from './parts.controller.js';
import { PartsService } from './parts.service.js';
import { RegistrationController } from './registration.controller.js';
import { RegistrationService } from './registration.service.js';
import { SignupController } from './signup.controller.js';
import { SignupService } from './signup.service.js';

@Module({
  controllers: [
    PartsController,
    PartGroupsController,
    SignupController,
    ApprovalsController,
    RegistrationController,
    MembersController,
  ],
  providers: [
    MembersService,
    PartsService,
    PartGroupsService,
    SignupService,
    ApprovalsService,
    RegistrationService,
    MemberManagementService,
    MemberActivityService,
    PhoneCipher,
  ],
  exports: [MembersService, PartGroupsService],
})
export class MembersModule {}

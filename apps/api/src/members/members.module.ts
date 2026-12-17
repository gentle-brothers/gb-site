import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PromotionsController } from './promotions.controller.js';
import { PromotionsService } from './promotions.service.js';
import { SignupNoticeService } from './signup-notice.service.js';
import { InvitesController } from './invites.controller.js';
import { InvitesService } from './invites.service.js';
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
  imports: [NotificationsModule],
  controllers: [
    PartsController,
    PartGroupsController,
    SignupController,
    ApprovalsController,
    RegistrationController,
    MembersController,
    PromotionsController,
    InvitesController,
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
    PromotionsService,
    SignupNoticeService,
    InvitesService,
  ],
  exports: [MembersService, PartGroupsService, PromotionsService, InvitesService],
})
export class MembersModule {}

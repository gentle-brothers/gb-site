import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PromotionsController } from './promotions.controller.js';
import { PromotionsService } from './promotions.service.js';
import { InvitesController } from './invites.controller.js';
import { InvitesService } from './invites.service.js';
import { MembersService } from './members.service.js';
import { PhoneCipher } from '../common/phone-cipher.js';
import { MemberManagementService } from './member-management.service.js';
import { MembersController } from './members.controller.js';
import { MemberActivityService } from './member-activity.service.js';
import { PartGroupsController } from './part-groups.controller.js';
import { PartGroupsService } from './part-groups.service.js';
import { PartsController } from './parts.controller.js';
import { PartsService } from './parts.service.js';
import { AvatarController } from './avatar.controller.js';
import { AvatarService } from './avatar.service.js';
import { MemberInviteService } from './member-invite.service.js';

@Module({
  imports: [NotificationsModule],
  controllers: [
    PartsController,
    PartGroupsController,
    AvatarController,
    MembersController,
    PromotionsController,
    InvitesController,
  ],
  providers: [
    AvatarService,
    MembersService,
    PartsService,
    PartGroupsService,
    MemberInviteService,
    MemberManagementService,
    MemberActivityService,
    PhoneCipher,
    PromotionsService,
    InvitesService,
  ],
  exports: [MembersService, PartGroupsService, PromotionsService, InvitesService],
})
export class MembersModule {}

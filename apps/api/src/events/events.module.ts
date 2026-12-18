import { ScoresModule } from '../scores/scores.module.js';
import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module.js';
import { MembersModule } from '../members/members.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { VoteNotificationsService } from './vote-notifications.service.js';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';
import { VotesService } from './votes.service.js';
import { AfterPartyService } from './after-party.service.js';
import { AfterPartyNoticeService } from './after-party-notice.service.js';
import { VenuesController } from './venues.controller.js';
import { VenuesService } from './venues.service.js';

@Module({
  imports: [AttendanceModule, MembersModule, NotificationsModule, ScoresModule],
  controllers: [VenuesController, EventsController],
  providers: [VenuesService, EventsService, VotesService, VoteNotificationsService, AfterPartyService, AfterPartyNoticeService],
  exports: [VenuesService, EventsService],
})
export class EventsModule {}

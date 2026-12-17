import { Module } from '@nestjs/common';
import { AttendancePolicyController } from './attendance-policy.controller.js';
import { AttendancePolicyService } from './attendance-policy.service.js';
import { AttendanceController } from './attendance.controller.js';
import { AttendanceService } from './attendance.service.js';
import { AttendanceHistoryController } from './attendance-history.controller.js';
import { AttendanceHistoryService } from './attendance-history.service.js';
import { AttendanceRosterController } from './attendance-roster.controller.js';
import { AttendanceRosterService } from './attendance-roster.service.js';
import { MembersModule } from '../members/members.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AttendanceRequestNoticeService } from './attendance-request-notice.service.js';
import { AttendanceApprovalController } from './attendance-approval.controller.js';
import { AttendanceApprovalService } from './attendance-approval.service.js';
import { AttendanceOverrideController } from './attendance-override.controller.js';
import { AttendanceOverrideService } from './attendance-override.service.js';
import { AttendanceRemindersService } from './attendance-reminders.service.js';

@Module({
  imports: [NotificationsModule, MembersModule],
  controllers: [AttendancePolicyController, AttendanceController, AttendanceHistoryController, AttendanceRosterController, AttendanceApprovalController, AttendanceOverrideController],
  providers: [AttendancePolicyService, AttendanceService, AttendanceHistoryService, AttendanceRosterService, AttendanceRemindersService, AttendanceRequestNoticeService, AttendanceApprovalService, AttendanceOverrideService],
  exports: [AttendancePolicyService, AttendanceRemindersService],
})
export class AttendanceModule {}

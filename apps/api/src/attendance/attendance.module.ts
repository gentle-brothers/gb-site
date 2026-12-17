import { Module } from '@nestjs/common';
import { AttendancePolicyController } from './attendance-policy.controller.js';
import { AttendancePolicyService } from './attendance-policy.service.js';
import { AttendanceController } from './attendance.controller.js';
import { AttendanceService } from './attendance.service.js';
import { AttendanceHistoryController } from './attendance-history.controller.js';
import { AttendanceHistoryService } from './attendance-history.service.js';
import { AttendanceRosterController } from './attendance-roster.controller.js';
import { AttendanceRosterService } from './attendance-roster.service.js';

@Module({
  controllers: [AttendancePolicyController, AttendanceController, AttendanceHistoryController, AttendanceRosterController],
  providers: [AttendancePolicyService, AttendanceService, AttendanceHistoryService, AttendanceRosterService],
  exports: [AttendancePolicyService],
})
export class AttendanceModule {}

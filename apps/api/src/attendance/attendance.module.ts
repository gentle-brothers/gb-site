import { Module } from '@nestjs/common';
import { AttendancePolicyController } from './attendance-policy.controller.js';
import { AttendancePolicyService } from './attendance-policy.service.js';
import { AttendanceController } from './attendance.controller.js';
import { AttendanceService } from './attendance.service.js';
import { AttendanceHistoryController } from './attendance-history.controller.js';
import { AttendanceHistoryService } from './attendance-history.service.js';

@Module({
  controllers: [AttendancePolicyController, AttendanceController, AttendanceHistoryController],
  providers: [AttendancePolicyService, AttendanceService, AttendanceHistoryService],
  exports: [AttendancePolicyService],
})
export class AttendanceModule {}

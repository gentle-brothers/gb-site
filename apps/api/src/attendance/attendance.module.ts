import { Module } from '@nestjs/common';
import { AttendancePolicyController } from './attendance-policy.controller.js';
import { AttendancePolicyService } from './attendance-policy.service.js';
import { AttendanceController } from './attendance.controller.js';
import { AttendanceService } from './attendance.service.js';

@Module({
  controllers: [AttendancePolicyController, AttendanceController],
  providers: [AttendancePolicyService, AttendanceService],
  exports: [AttendancePolicyService],
})
export class AttendanceModule {}

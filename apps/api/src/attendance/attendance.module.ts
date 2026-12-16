import { Module } from '@nestjs/common';
import { AttendancePolicyController } from './attendance-policy.controller.js';
import { AttendancePolicyService } from './attendance-policy.service.js';

@Module({
  controllers: [AttendancePolicyController],
  providers: [AttendancePolicyService],
  exports: [AttendancePolicyService],
})
export class AttendanceModule {}

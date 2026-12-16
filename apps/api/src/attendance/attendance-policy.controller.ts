import { Body, Controller, Get, Put } from '@nestjs/common';
import { attendancePolicySchema, Role, type AttendancePolicyInput } from '@gentle-brothers/shared';
import { Roles } from '../common/roles.decorator.js';
import { AttendancePolicyService } from './attendance-policy.service.js';

/** 출석 규칙 설정 (ST-06). 운영진 이상만 보고 바꾼다. 파트장과 신입에게는 열지 않는다. */
@Roles(Role.STAFF)
@Controller('attendance-policy')
export class AttendancePolicyController {
  constructor(private readonly policy: AttendancePolicyService) {}

  @Get()
  current() {
    return this.policy.getCurrent();
  }

  @Put()
  save(@Body({ schema: attendancePolicySchema }) body: AttendancePolicyInput) {
    return this.policy.save(body);
  }
}

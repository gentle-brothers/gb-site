import { Module } from '@nestjs/common';
import { MembersService } from './members.service.js';
import { PhoneCipher } from '../common/phone-cipher.js';
import { PartsController } from './parts.controller.js';
import { PartsService } from './parts.service.js';
import { SignupController } from './signup.controller.js';
import { SignupService } from './signup.service.js';

@Module({
  controllers: [PartsController, SignupController],
  providers: [MembersService, PartsService, SignupService, PhoneCipher],
  exports: [MembersService],
})
export class MembersModule {}

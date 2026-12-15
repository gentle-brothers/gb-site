import { Module } from '@nestjs/common';
import { MembersService } from './members.service.js';
import { PartsController } from './parts.controller.js';
import { PartsService } from './parts.service.js';

@Module({
  controllers: [PartsController],
  providers: [MembersService, PartsService],
  exports: [MembersService],
})
export class MembersModule {}

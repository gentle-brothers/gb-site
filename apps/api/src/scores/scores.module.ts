import { Module } from '@nestjs/common';
import { ConcertsController } from './concerts.controller.js';
import { ConcertsService } from './concerts.service.js';

/** 공연, 곡, 악보. 악보 파일은 M5에서 붙인다. */
@Module({
  controllers: [ConcertsController],
  providers: [ConcertsService],
  exports: [ConcertsService],
})
export class ScoresModule {}

import { Module } from '@nestjs/common';
import { InternalSecretGuard } from './internal-secret.guard.js';
import { JobsController } from './jobs.controller.js';
import { NotificationQueue } from './notification-queue.js';
import { NotificationRunner } from './notification-runner.js';
import { PushController } from './push.controller.js';
import { PushService } from './push.service.js';

@Module({
  controllers: [PushController, JobsController],
  providers: [PushService, NotificationQueue, NotificationRunner, InternalSecretGuard],
  exports: [PushService, NotificationQueue, NotificationRunner],
})
export class NotificationsModule {}

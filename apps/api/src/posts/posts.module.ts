import { Module } from '@nestjs/common';
import { MembersModule } from '../members/members.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PostNotificationsService } from './post-notifications.service.js';
import { PostsController } from './posts.controller.js';
import { PostsService } from './posts.service.js';

@Module({
  imports: [MembersModule, NotificationsModule],
  controllers: [PostsController],
  providers: [PostsService, PostNotificationsService],
  exports: [PostsService],
})
export class PostsModule {}

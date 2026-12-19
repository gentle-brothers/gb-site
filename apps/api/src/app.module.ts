import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_PIPE } from '@nestjs/core';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { createSchemaPipe } from './common/validation.js';
import { AttendanceModule } from './attendance/attendance.module.js';
import { AuthModule } from './auth/auth.module.js';
import { EventsModule } from './events/events.module.js';
import { HealthModule } from './health/health.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { MembersModule } from './members/members.module.js';
import { PostsModule } from './posts/posts.module.js';
import { ScoresModule } from './scores/scores.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { StorageModule } from './storage/storage.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    StorageModule,
    MembersModule,
    AttendanceModule,
    EventsModule,
    ScoresModule,
    PostsModule,
    NotificationsModule,
    AuthModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // @Body({ schema }) 등 zod 검증을 실제로 실행한다. 등록하지 않으면 검증이 건너뛰어진다.
    { provide: APP_PIPE, useFactory: createSchemaPipe },
  ],
})
export class AppModule {}

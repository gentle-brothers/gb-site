import { Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Public } from '../common/public.decorator.js';
import { InternalSecretGuard } from './internal-secret.guard.js';
import { NotificationRunner } from './notification-runner.js';

/** 로그인 대신 공유 비밀 헤더(X-Internal-Secret)로 보호한다. */
@Public()
@UseGuards(InternalSecretGuard)
@Controller('internal/jobs')
export class JobsController {
  constructor(private readonly runner: NotificationRunner) {}

  @Post('run')
  @HttpCode(200)
  run() {
    return this.runner.runDue(new Date());
  }
}

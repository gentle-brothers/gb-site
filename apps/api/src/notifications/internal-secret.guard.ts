import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** 외부 스케줄러만 부르는 엔드포인트. 비밀 값이 설정돼 있지 않으면 아무도 통과하지 못한다. */
@Injectable()
export class InternalSecretGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const secret = this.config.get<string>('INTERNAL_JOB_SECRET') ?? '';
    const given = context.switchToHttp().getRequest<Request>().headers['x-internal-secret'];
    // 짧은 값은 추측할 수 있어 설정하지 않은 것으로 본다.
    if (secret.length < 32 || typeof given !== 'string' || !timingSafeEqual(digest(given), digest(secret))) {
      throw new UnauthorizedException();
    }
    return true;
  }
}

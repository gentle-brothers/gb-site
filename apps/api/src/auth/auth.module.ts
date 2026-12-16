import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { MembersModule } from '../members/members.module.js';
import { AuthCookieService } from './auth-cookie.service.js';
import { ACCESS_TTL_SEC } from './auth.constants.js';
import { AccountsController } from './accounts.controller.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { MemberAccessGuard } from './member-access.guard.js';
import { PartScopeGuard } from './part-scope.guard.js';
import { RolesGuard } from './roles.guard.js';
import { GoogleService } from './google.service.js';
import { KakaoService } from './kakao.service.js';
import { TokenService } from './token.service.js';

@Module({
  imports: [
    MembersModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        signOptions: { algorithm: 'HS256', expiresIn: ACCESS_TTL_SEC },
      }),
    }),
  ],
  controllers: [AuthController, AccountsController],
  providers: [
    AuthService,
    TokenService,
    KakaoService,
    GoogleService,
    AuthCookieService,
    // 가드 순서: 로그인 → 승인 상태와 신분 → 권한(@Roles) → 파트장 범위(@PartScope). 기본은 로그인 필수이고 공개 엔드포인트만 @Public()으로 연다.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: MemberAccessGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PartScopeGuard },
  ],
})
export class AuthModule {}

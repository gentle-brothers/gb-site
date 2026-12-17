import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthProvider, MemberStatus } from '@gentle-brothers/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { INVITE_TICKET_TTL_MS, REFRESH_TTL_MS } from './auth.constants.js';

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
}

export const hashToken = (raw: string) =>
  createHash('sha256').update(raw).digest('hex');

@Injectable()
export class TokenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  /**
   * 계정 연결 흐름용 단기 토큰. "어느 단원에게 어느 수단을 연결하는지"를 콜백까지 위조 없이 전달한다.
   * 액세스 토큰과 서명 키를 달리해서 이 토큰으로는 로그인할 수 없다.
   */
  signLinkToken(memberId: string, provider: string) {
    return this.jwt.signAsync(
      { sub: memberId, provider },
      { secret: this.linkSecret(), expiresIn: 10 * 60 },
    );
  }

  /** 유효하고 provider가 같으면 단원 id를, 아니면 null을 돌려준다. */
  async verifyLinkToken(token: string, provider: string) {
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; provider: string }>(
        token,
        { secret: this.linkSecret(), algorithms: ['HS256'] },
      );
      return payload.provider === provider ? payload.sub : null;
    } catch {
      return null;
    }
  }

  private linkSecret() {
    return `${this.config.getOrThrow<string>('JWT_ACCESS_SECRET')}:oauth-link`;
  }

  /** 코드를 아직 확인하지 않은 로그인 계정을 코드 입력까지 위조 없이 들고 간다. 로그인에는 쓸 수 없다. */
  signInviteTicket(provider: AuthProvider, providerUserId: string) {
    return this.jwt.signAsync(
      { provider, providerUserId },
      { secret: this.inviteSecret(), expiresIn: INVITE_TICKET_TTL_MS / 1000 },
    );
  }

  async verifyInviteTicket(token: string) {
    try {
      const { provider, providerUserId } = await this.jwt.verifyAsync<{ provider: AuthProvider; providerUserId: string }>(
        token,
        { secret: this.inviteSecret(), algorithms: ['HS256'] },
      );
      return { provider, providerUserId };
    } catch {
      return null;
    }
  }

  private inviteSecret() {
    return `${this.config.getOrThrow<string>('JWT_ACCESS_SECRET')}:invite`;
  }

  /** 새 로그인: 새 토큰 가족을 시작한다. */
  issue(member: { id: string; role: string }) {
    return this.issueInFamily(member, randomUUID());
  }

  /** 리프레시 토큰을 새 토큰으로 회전한다. 이미 폐기된 토큰이 다시 오면 그 가족 전체를 폐기한다. */
  async rotate(rawRefreshToken: string): Promise<IssuedTokens> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawRefreshToken) },
      include: { member: true },
    });
    if (!stored) throw new UnauthorizedException();

    if (stored.revokedAt) {
      await this.revokeFamily(stored.familyId);
      throw new UnauthorizedException();
    }
    if (stored.expiresAt <= new Date()) throw new UnauthorizedException();
    if (stored.member.status === MemberStatus.LEFT) {
      throw new UnauthorizedException();
    }

    // 동시에 두 번 오면 한쪽만 성공하도록 "아직 폐기 안 된 것만" 조건으로 폐기한다.
    const revoked = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (revoked.count === 0) throw new UnauthorizedException();

    return this.issueInFamily(stored.member, stored.familyId);
  }

  /** 로그아웃: 이 토큰이 속한 가족을 폐기한다. 모르는 토큰이면 아무것도 하지 않는다. */
  async revoke(rawRefreshToken: string) {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawRefreshToken) },
    });
    if (stored) await this.revokeFamily(stored.familyId);
  }

  private revokeFamily(familyId: string) {
    return this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async issueInFamily(
    member: { id: string; role: string },
    familyId: string,
  ): Promise<IssuedTokens> {
    const refreshToken = randomBytes(32).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        memberId: member.id,
        familyId,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    });
    const accessToken = await this.jwt.signAsync({
      sub: member.id,
      role: member.role,
    });
    return { accessToken, refreshToken };
  }
}

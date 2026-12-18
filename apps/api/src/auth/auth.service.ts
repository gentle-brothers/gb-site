import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthProvider } from '@gentle-brothers/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import type { OAuthProfile } from './oauth.types.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /** 로그인 계정에 연결된 단원. 처음 보는 계정이면 null이고, 초대 코드를 확인하기 전에는 아무것도 만들지 않는다. */
  async findMember(provider: AuthProvider, profile: OAuthProfile) {
    const account = await this.prisma.authAccount.findUnique({
      where: { provider_providerUserId: { provider, providerUserId: profile.id } },
      include: { member: true },
    });
    return account?.member ?? null;
  }

  /** 로그인한 단원에게 다른 로그인 수단을 연결한다. */
  async linkAccount(
    memberId: string,
    provider: AuthProvider,
    profile: OAuthProfile,
  ) {
    const owner = await this.prisma.authAccount.findUnique({
      where: {
        provider_providerUserId: { provider, providerUserId: profile.id },
      },
    });
    if (owner) {
      if (owner.memberId === memberId) return; // 이미 내 계정이면 그대로 성공
      throw accountAlreadyLinked();
    }

    try {
      await this.prisma.authAccount.create({
        data: { provider, providerUserId: profile.id, memberId },
      });
    } catch (error) {
      // 동시에 연결되었거나, 이 단원에 같은 수단이 이미 있어서 유니크 제약에 걸린 경우
      const raced = await this.prisma.authAccount.findUnique({
        where: {
          provider_providerUserId: { provider, providerUserId: profile.id },
        },
      });
      if (raced) {
        if (raced.memberId === memberId) return;
        throw accountAlreadyLinked();
      }
      const sameProvider = await this.prisma.authAccount.findFirst({
        where: { memberId, provider },
      });
      if (sameProvider) throw providerAlreadyLinked();
      throw error;
    }
  }

  async listAccounts(memberId: string) {
    const accounts = await this.prisma.authAccount.findMany({
      where: { memberId },
      orderBy: { createdAt: 'asc' },
    });
    // providerUserId는 내려주지 않는다.
    return accounts.map((a) => ({ provider: a.provider, linkedAt: a.createdAt }));
  }

  /** 로그인 수단을 해제한다. 마지막 하나는 해제할 수 없다. */
  async unlinkAccount(memberId: string, provider: AuthProvider) {
    await this.prisma.$transaction(async (tx) => {
      // 동시에 두 수단을 해제해 0개가 되는 것을 막으려고 단원 행을 잠근다.
      await tx.$queryRaw`SELECT id FROM member WHERE id = ${memberId}::uuid FOR UPDATE`;
      const accounts = await tx.authAccount.findMany({ where: { memberId } });
      const target = accounts.find((a) => a.provider === provider);
      if (!target) {
        throw new NotFoundException({
          code: 'ACCOUNT_NOT_LINKED',
          message: '연결되어 있지 않은 로그인 수단이에요',
        });
      }
      if (accounts.length <= 1) {
        throw new ConflictException({
          code: 'LAST_ACCOUNT',
          message: '마지막 로그인 수단은 해제할 수 없어요',
        });
      }
      await tx.authAccount.delete({ where: { id: target.id } });
    });
  }
}

const accountAlreadyLinked = () =>
  new ConflictException({
    code: 'ACCOUNT_ALREADY_LINKED',
    message: '이미 다른 단원에 연결된 계정이에요',
  });

const providerAlreadyLinked = () =>
  new ConflictException({
    code: 'PROVIDER_ALREADY_LINKED',
    message: '이미 같은 로그인 수단이 연결되어 있어요',
  });

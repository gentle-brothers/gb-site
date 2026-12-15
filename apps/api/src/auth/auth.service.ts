import { Injectable } from '@nestjs/common';
import { AuthProvider } from '@gentle-brothers/shared';
import { MembersService } from '../members/members.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { KakaoProfile } from './kakao.service.js';

const DEFAULT_NAME = '카카오 사용자';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly members: MembersService,
  ) {}

  /** 카카오 계정으로 단원을 찾는다. 없으면 가입 대기 단원과 로그인 계정을 함께 만든다. */
  async findOrCreateMemberByKakao(profile: KakaoProfile) {
    const find = () =>
      this.prisma.authAccount.findUnique({
        where: {
          provider_providerUserId: {
            provider: AuthProvider.KAKAO,
            providerUserId: profile.id,
          },
        },
        include: { member: true },
      });

    const existing = await find();
    if (existing) return existing.member;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const member = await this.members.createPending(
          profile.nickname ?? DEFAULT_NAME,
          tx,
        );
        await tx.authAccount.create({
          data: {
            provider: AuthProvider.KAKAO,
            providerUserId: profile.id,
            memberId: member.id,
          },
        });
        return member;
      });
    } catch (error) {
      // 같은 카카오 계정으로 동시에 첫 로그인하면 유니크 제약에 걸린다. 먼저 만들어진 쪽을 쓴다.
      const raced = await find();
      if (raced) return raced.member;
      throw error;
    }
  }
}

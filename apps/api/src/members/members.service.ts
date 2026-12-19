import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class MembersService {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string) {
    return this.prisma.member.findUnique({ where: { id }, include: { part: { select: { name: true, abbreviation: true } } } });
  }

  /** 접근 판단에 쓰는 최소 정보. 요청마다 읽으므로 필요한 칼럼만 가져온다. */
  findAccessState(id: string) {
    return this.prisma.member.findUnique({
      where: { id },
      select: {
        id: true,
        role: true,
        status: true,
        memberType: true,
        partId: true,
        isPartLeader: true,
        position: true,
        privacyConsentedAt: true,
      },
    });
  }
}

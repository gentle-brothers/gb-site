import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

@Injectable()
export class MembersService {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string) {
    return this.prisma.member.findUnique({ where: { id } });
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
      },
    });
  }

  /** 첫 로그인 직후 만드는 가입 대기 단원. 파트와 실명은 가입 신청에서 채운다. */
  createPending(name: string, db: Prisma.TransactionClient = this.prisma) {
    return db.member.create({ data: { name } });
  }
}

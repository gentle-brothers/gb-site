import { MemberStatus } from '@gentle-brothers/shared';
import type { PrismaService } from '../prisma/prisma.service.js';

/** 신청자의 임시 출석 알림을 받을 파트장. 본인은 뺀다. */
export const partLeaderWhere = (member: { id: string; partId: string }) => ({
  partId: member.partId,
  isPartLeader: true,
  status: MemberStatus.ACTIVE,
  mergedIntoId: null,
  id: { not: member.id },
});

export const countPartLeaders = async (prisma: PrismaService, member: { id: string; partId: string | null }) =>
  member.partId ? prisma.member.count({ where: partLeaderWhere({ id: member.id, partId: member.partId }) }) : 0;

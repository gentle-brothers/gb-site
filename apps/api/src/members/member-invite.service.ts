import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import {
  ApiErrorCode,
  MemberStatus,
  nameSchema,
  todayKst,
  type InviteBulkRow,
  type InviteDto,
  type inviteBulkSchema,
  type inviteMemberSchema,
} from '@gentle-brothers/shared';
import type { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { InvitesService } from './invites.service.js';

type Db = Prisma.TransactionClient | PrismaService;
type NewMember = { id: string; name: string; partId: string; memberType: 'REGULAR' | 'NEW' };

/** 같은 이름과 파트인지 볼 때 쓰는 단원 상태. 탈단도 포함해 기록이 둘로 갈라지는 것을 막는다. */
const DUPLICATE_STATUSES = [MemberStatus.ACTIVE, MemberStatus.ON_LEAVE, MemberStatus.LEFT];
const key = (name: string, partId: string) => `${name.trim().toLowerCase()}|${partId}`;

/**
 * 동시에 두 번 초대해도 중복이 생기지 않도록 확인과 저장은 이 잠금 안에서 한다.
 * 잠금 함수가 void를 돌려주므로 $queryRaw가 아니라 $executeRaw로 실행한다(결과를 읽다가 실패한다).
 */
const LOCK_SQL = "SELECT pg_advisory_xact_lock(hashtext('member-registration'))";

/**
 * 새 단원 초대. 이름과 파트로 단원을 만들고 초대 코드를 발급한다.
 * 만든 단원은 바로 활동 상태이고 로그인 수단이 없으며, 본인이 코드로 연결한다. 입단년월은 이번 달이다.
 */
@Injectable()
export class MemberInviteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly invites: InvitesService,
  ) {}

  /** 한 명 초대. 같은 이름과 파트의 단원이 있으면 allowDuplicate가 아닌 한 409다. */
  async invite(actorId: string, input: z.output<typeof inviteMemberSchema>): Promise<{ id: string; invite: InviteDto }> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(LOCK_SQL);

      const part = await tx.part.findUnique({ where: { id: input.partId }, select: { id: true } });
      if (!part) {
        throw new BadRequestException({
          code: ApiErrorCode.PART_NOT_AVAILABLE,
          message: '없는 파트예요. 목록을 새로 불러와 주세요',
        });
      }

      if (!input.allowDuplicate) {
        const duplicates = await this.findDuplicates(tx, input.name, input.partId);
        if (duplicates.length > 0) {
          throw new ConflictException({
            code: ApiErrorCode.MEMBER_DUPLICATE,
            message: '같은 이름과 파트의 단원이 이미 있어요',
            details: { duplicates },
          });
        }
      }

      const id = randomUUID();
      await this.insert(tx, [{ id, name: input.name, partId: input.partId, memberType: input.memberType }]);
      return { id, invite: await this.invites.issueWithin(tx, id, actorId) };
    });
  }

  /** 이름과 파트로 여러 명을 초대한다. 정상인 줄만 등록하고 7일 코드를 만든다. dryRun이면 저장하지 않는다. */
  async inviteBulk(actorId: string, input: z.output<typeof inviteBulkSchema>): Promise<{ rows: InviteBulkRow[] }> {
    const run = async (db: Db) => {
      const [parts, existing] = await Promise.all([
        db.part.findMany({ select: { id: true } }),
        db.member.findMany({
          where: { status: { in: DUPLICATE_STATUSES }, mergedIntoId: null, partId: { not: null } },
          select: { name: true, partId: true },
        }),
      ]);
      const partIds = new Set(parts.map((p) => p.id));
      const taken = new Set(existing.map((m) => key(m.name, m.partId!)));
      const accepted: (NewMember & { index: number })[] = [];
      const rows: InviteBulkRow[] = input.rows.map((row, index) => {
        const name = nameSchema.safeParse(row.name);
        if (!name.success) return { status: 'ERROR', reason: name.error.issues[0]!.message };
        if (!partIds.has(row.partId)) return { status: 'ERROR', reason: '파트를 골라 주세요' };
        const k = key(name.data, row.partId);
        if (taken.has(k)) return { status: 'DUPLICATE', reason: '이미 등록된 단원이에요' };
        taken.add(k); // 같은 요청 안에서 또 나오면 뒤쪽 줄이 중복이다.
        accepted.push({ index, id: randomUUID(), name: name.data, partId: row.partId, memberType: input.memberType });
        return { status: 'OK' };
      });
      return { rows, accepted };
    };

    if (input.dryRun) return { rows: (await run(this.prisma)).rows };

    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(LOCK_SQL);
        const { rows, accepted } = await run(tx);
        await this.insert(tx, accepted);
        const invites = await this.invites.issueManyWithin(tx, accepted.map((a) => a.id), actorId);
        accepted.forEach((a, i) => (rows[a.index]!.invite = { ...invites[i]!, memberId: a.id }));
        return { rows };
      },
      { timeout: 30_000 },
    );
  }

  /** 같은 이름과 파트의 기존 단원 */
  private async findDuplicates(db: Db, name: string, partId: string) {
    const rows = await db.member.findMany({
      where: {
        partId,
        status: { in: DUPLICATE_STATUSES },
        mergedIntoId: null,
        name: { equals: name.trim(), mode: 'insensitive' },
      },
      include: { part: { select: { name: true } } },
    });
    return rows.map((m) => ({
      id: m.id,
      name: m.name,
      partName: m.part?.name ?? null,
      status: m.status,
      joinedYear: m.joinedYear,
      joinedMonth: m.joinedMonth,
    }));
  }

  private async insert(tx: Prisma.TransactionClient, items: NewMember[]) {
    if (items.length === 0) return;
    const today = todayKst();
    await tx.member.createMany({
      data: items.map(({ id, name, partId, memberType }) => ({
        id,
        name,
        partId,
        memberType,
        joinedYear: Number(today.slice(0, 4)),
        joinedMonth: Number(today.slice(5, 7)),
        status: MemberStatus.ACTIVE,
      })),
    });
  }
}

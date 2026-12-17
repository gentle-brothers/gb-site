import { randomInt, randomUUID } from 'node:crypto';
import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ApiErrorCode,
  INVITE_BULK_TTL_DAYS,
  INVITE_CODE_LENGTH,
  INVITE_TTL_HOURS,
  InviteStatus,
  MemberStatus,
  Role,
  todayKst,
  type InviteDto,
  type InviteListItem,
} from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import { PhoneCipher } from '../common/phone-cipher.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const HOUR = 3_600_000;
export const INVITE_TTL_MS = INVITE_TTL_HOURS * HOUR;
const BULK_TTL_MS = INVITE_BULK_TTL_DAYS * 24 * HOUR;
/** 초대를 받을 수 있는 단원 상태 */
const INVITABLE = [MemberStatus.ACTIVE, MemberStatus.ON_LEAVE];
/** 유효한 코드끼리 겹치지 않도록 발급은 이 잠금 안에서 한다. */
const LOCK_SQL = "SELECT pg_advisory_xact_lock(hashtext('invite-code'))";

const unused = (now: Date) => ({ usedAt: null, revokedAt: null, expiresAt: { gt: now } });

/** 단원 초대 코드. 코드 값은 오류 메시지나 로그에 넣지 않는다. */
@Injectable()
export class InvitesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: PhoneCipher,
  ) {}

  /** 운영진 이상에게 보여 주는 초대 현황 */
  async list(user: AuthUser): Promise<InviteListItem[]> {
    const now = new Date();
    const members = await this.prisma.member.findMany({
      where: { status: { in: INVITABLE }, mergedIntoId: null },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        role: true,
        memberType: true,
        part: { select: { name: true } },
        _count: { select: { authAccounts: true } },
        inviteCodes: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    return members.map((member) => {
      const latest = member.inviteCodes[0];
      const active = latest && !latest.usedAt && !latest.revokedAt && latest.expiresAt > now ? latest : null;
      const status = active
        ? InviteStatus.PENDING
        : member._count.authAccounts > 0
          ? InviteStatus.JOINED
          : latest && !latest.usedAt
            ? InviteStatus.EXPIRED
            : InviteStatus.NOT_ISSUED;
      const restricted = !this.mayManage(user, member.role);
      return {
        memberId: member.id,
        name: member.name,
        partName: member.part?.name ?? null,
        memberType: member.memberType,
        status,
        code: active && !restricted ? this.cipher.decrypt(active.codeEncrypted) : null,
        expiresAt: active?.expiresAt.toISOString() ?? null,
        restricted,
      };
    });
  }

  /** 발급과 재발급. 이전 코드는 바로 쓸 수 없게 된다. */
  async issue(user: AuthUser, memberId: string): Promise<InviteDto> {
    return this.prisma.$transaction(async (tx) => {
      const member = await tx.member.findUnique({
        where: { id: memberId },
        select: { role: true, status: true, mergedIntoId: true },
      });
      if (!member || member.mergedIntoId) throw new NotFoundException('단원을 찾을 수 없어요');
      if (!this.mayManage(user, member.role)) {
        throw new ForbiddenException({
          code: ApiErrorCode.ROLE_REQUIRED,
          message: '운영진, 관리자의 초대 코드는 관리자만 발급할 수 있어요',
        });
      }
      if (!(INVITABLE as string[]).includes(member.status)) {
        throw new ConflictException({
          code: ApiErrorCode.MEMBER_STATE_INVALID,
          message: '활동 중이거나 휴단 중인 단원만 초대할 수 있어요',
        });
      }
      return this.issueWithin(tx, memberId, user.id);
    });
  }

  /** 로그인 수단도 유효한 코드도 없는 단원 모두에게 발급한다. 다시 눌러도 이미 받은 코드는 그대로다. */
  async issueMissing(user: AuthUser): Promise<{ issued: number }> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(LOCK_SQL);
      const members = await tx.member.findMany({
        where: {
          status: { in: INVITABLE },
          mergedIntoId: null,
          authAccounts: { none: {} },
          inviteCodes: { none: unused(new Date()) },
          ...(user.role === Role.ADMIN ? {} : { role: Role.MEMBER }),
        },
        select: { id: true },
      });
      await this.create(tx, members.map((m) => m.id), user.id, BULK_TTL_MS);
      return { issued: members.length };
    });
  }

  /** 다른 작업의 트랜잭션 안에서 24시간 코드를 발급한다. 권한은 부르는 쪽이 확인한다. */
  async issueWithin(tx: Prisma.TransactionClient, memberId: string, actorId: string | null): Promise<InviteDto> {
    await tx.$executeRawUnsafe(LOCK_SQL);
    const [invite] = await this.create(tx, [memberId], actorId, INVITE_TTL_MS);
    return invite!;
  }

  /** 지금 쓸 수 있는 코드인지. 만료, 사용, 재발급 전 코드와 초대할 수 없는 단원의 코드는 null */
  async findUsable(code: string): Promise<{ id: string; memberId: string } | null> {
    return this.prisma.inviteCode.findFirst({
      where: { codeHash: this.cipher.digest(code), ...unused(new Date()), member: { status: { in: INVITABLE } } },
      select: { id: true, memberId: true },
    });
  }

  /** 첫 관리자를 만드는 운영 스크립트용. 같은 이름과 파트의 단원이 있으면 그 단원을 관리자로 올린다. */
  async issueForAdmin(name: string, partName: string): Promise<InviteDto & { created: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      const part = await tx.part.findFirst({ where: { name: partName }, select: { id: true } });
      if (!part) throw new NotFoundException(`없는 파트예요: ${partName}`);
      const found = await tx.member.findMany({
        where: { name, partId: part.id, status: { in: INVITABLE }, mergedIntoId: null },
        select: { id: true },
      });
      if (found.length > 1) throw new ConflictException('같은 이름과 파트의 단원이 여러 명이에요');
      const id = found[0]?.id ?? randomUUID();
      if (found[0]) {
        await tx.member.update({ where: { id }, data: { role: Role.ADMIN } });
      } else {
        const today = todayKst();
        await tx.member.create({
          data: {
            id,
            name,
            partId: part.id,
            role: Role.ADMIN,
            memberType: 'REGULAR',
            status: MemberStatus.ACTIVE,
            joinedYear: Number(today.slice(0, 4)),
            joinedMonth: Number(today.slice(5, 7)),
          },
        });
      }
      return { ...(await this.issueWithin(tx, id, null)), created: !found[0] };
    });
  }

  private mayManage(user: AuthUser, targetRole: string) {
    return user.role === Role.ADMIN || targetRole === Role.MEMBER;
  }

  /** 잠금을 잡은 트랜잭션에서만 부른다. 왕복을 줄이려고 한 번에 넣는다. */
  private async create(
    tx: Prisma.TransactionClient,
    memberIds: string[],
    actorId: string | null,
    ttlMs: number,
  ): Promise<InviteDto[]> {
    if (memberIds.length === 0) return [];
    const now = new Date();
    await tx.inviteCode.updateMany({
      where: { memberId: { in: memberIds }, usedAt: null, revokedAt: null },
      data: { revokedAt: now },
    });
    const live = await tx.inviteCode.findMany({ where: unused(now), select: { codeHash: true } });
    const taken = new Set(live.map((row) => row.codeHash));
    const expiresAt = new Date(now.getTime() + ttlMs);
    const rows = memberIds.map((memberId) => {
      let code: string;
      let codeHash: string;
      do {
        code = String(randomInt(10 ** INVITE_CODE_LENGTH)).padStart(INVITE_CODE_LENGTH, '0');
        codeHash = this.cipher.digest(code);
      } while (taken.has(codeHash));
      taken.add(codeHash);
      return { code, data: { memberId, codeHash, codeEncrypted: this.cipher.encrypt(code), expiresAt, createdById: actorId } };
    });
    await tx.inviteCode.createMany({ data: rows.map((row) => row.data) });
    return rows.map(({ code }) => ({ code, expiresAt: expiresAt.toISOString() }));
  }
}

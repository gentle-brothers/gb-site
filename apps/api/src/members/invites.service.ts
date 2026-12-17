import { randomInt, randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import {
  ApiErrorCode,
  INVITE_LOCK_MINUTES,
  INVITE_MAX_ATTEMPTS,
  INVITE_BULK_TTL_DAYS,
  INVITE_CODE_LENGTH,
  INVITE_TTL_HOURS,
  InviteStatus,
  MemberStatus,
  Role,
  todayKst,
  type InviteDto,
  type InviteListItem,
  type onboardingSchema,
  type AuthProvider,
  type OnboardingInfo,
} from '@gentle-brothers/shared';
import type { z } from 'zod';
import type { AuthUser } from '../common/current-user.decorator.js';
import { PhoneCipher } from '../common/phone-cipher.js';
import type { NotificationJob, Prisma } from '../generated/prisma/client.js';
import { NotificationQueue, type NotificationPlan } from '../notifications/notification-queue.js';
import { PrismaService } from '../prisma/prisma.service.js';

const HOUR = 3_600_000;
export const INVITE_TTL_MS = INVITE_TTL_HOURS * HOUR;
const BULK_TTL_MS = INVITE_BULK_TTL_DAYS * 24 * HOUR;
/** 초대를 받을 수 있는 단원 상태 */
const INVITABLE = [MemberStatus.ACTIVE, MemberStatus.ON_LEAVE];
/** 유효한 코드끼리 겹치지 않도록 발급은 이 잠금 안에서 한다. */
const LOCK_SQL = "SELECT pg_advisory_xact_lock(hashtext('invite-code'))";

/** 계정 하나가 아니라 여러 계정을 바꿔 가며 맞히는 것을 막는 전체 한도(1시간) */
const GLOBAL_MAX_FAILURES = 50;
const REDEEM_LOCK_SQL = "SELECT pg_advisory_xact_lock(hashtext('invite-redeem'))";
const locked = () =>
  new HttpException(
    { code: ApiErrorCode.INVITE_LOCKED, message: `여러 번 틀려서 잠시 막았어요. ${INVITE_LOCK_MINUTES}분 뒤에 다시 입력해 주세요.` },
    429,
  );

const unused = (now: Date) => ({ usedAt: null, revokedAt: null, expiresAt: { gt: now } });

/** 단원 초대 코드. 코드 값은 오류 메시지나 로그에 넣지 않는다. */
@Injectable()
export class InvitesService implements OnModuleInit {
  private readonly logger = new Logger(InvitesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: PhoneCipher,
    private readonly queue: NotificationQueue,
  ) {}

  onModuleInit() {
    this.queue.register('MEMBER_JOINED', (job) => this.planJoined(job));
  }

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

  /** 여러 명 초대용. 7일 코드를 한 번에 만든다. 권한은 부르는 쪽이 확인한다. */
  async issueManyWithin(tx: Prisma.TransactionClient, memberIds: string[], actorId: string): Promise<InviteDto[]> {
    await tx.$executeRawUnsafe(LOCK_SQL);
    return this.create(tx, memberIds, actorId, BULK_TTL_MS);
  }

  /** 지금 쓸 수 있는 코드인지. 만료, 사용, 재발급 전 코드와 초대할 수 없는 단원의 코드는 null */
  async findUsable(code: string): Promise<{ id: string; memberId: string } | null> {
    return this.prisma.inviteCode.findFirst({
      where: { codeHash: this.cipher.digest(code), ...unused(new Date()), member: { status: { in: INVITABLE } } },
      select: { id: true, memberId: true },
    });
  }

  /**
   * 코드를 확인해 로그인 계정을 그 단원에 연결한다. 틀린 횟수는 DB에 남긴다(인스턴스가 꺼져도 유지).
   * 승인 대기로 남아 있던 계정은 옮기고, 그 신청용 단원은 병합된 것으로 끝낸다.
   */
  async redeem(account: { provider: AuthProvider; providerUserId: string }, code: string) {
    const { provider, providerUserId } = account;
    const accountKey = this.cipher.digest(`${provider}:${providerUserId}`);
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(REDEEM_LOCK_SQL);
      const now = new Date();
      const ago = (ms: number) => new Date(now.getTime() - ms);
      const failures = await tx.inviteAttempt.count({
        where: { accountKey, createdAt: { gt: ago(INVITE_LOCK_MINUTES * 60_000) } },
      });
      const total = await tx.inviteAttempt.count({ where: { createdAt: { gt: ago(HOUR) } } });
      if (failures >= INVITE_MAX_ATTEMPTS || total >= GLOBAL_MAX_FAILURES) return { kind: 'locked' as const };

      const invite = await tx.inviteCode.findFirst({
        where: { codeHash: this.cipher.digest(code), ...unused(now), member: { status: { in: INVITABLE } } },
        select: { id: true, memberId: true },
      });
      if (!invite) {
        await tx.inviteAttempt.deleteMany({ where: { createdAt: { lte: ago(HOUR) } } });
        await tx.inviteAttempt.create({ data: { accountKey } });
        return { kind: 'wrong' as const, remaining: INVITE_MAX_ATTEMPTS - failures - 1 };
      }

      const owner = await tx.authAccount.findUnique({
        where: { provider_providerUserId: { provider, providerUserId } },
        select: { id: true, memberId: true, member: { select: { status: true } } },
      });
      if (owner && owner.memberId !== invite.memberId && owner.member.status !== MemberStatus.PENDING) {
        return { kind: 'linked' as const };
      }
      const { memberId } = invite;
      await tx.inviteCode.update({ where: { id: invite.id }, data: { usedAt: now } });
      const revoke = (id: string) =>
        tx.refreshToken.updateMany({ where: { memberId: id, revokedAt: null }, data: { revokedAt: now } });
      // 계정을 바꾼 단원: 같은 종류의 이전 연결을 교체하고 그 세션을 끊는다.
      const same = await tx.authAccount.findUnique({ where: { memberId_provider: { memberId, provider } } });
      if (same && same.providerUserId !== providerUserId) {
        await tx.authAccount.delete({ where: { id: same.id } });
        await tx.authAccountUnlinkLog.create({ data: { memberId, actorId: memberId, provider } });
        await revoke(memberId);
      }
      if (!owner) {
        await tx.authAccount.create({ data: { provider, providerUserId, memberId } });
      } else if (owner.memberId !== memberId) {
        await tx.authAccount.update({ where: { id: owner.id }, data: { memberId } });
        await tx.member.update({ where: { id: owner.memberId }, data: { status: MemberStatus.LEFT, mergedIntoId: memberId } });
        await revoke(owner.memberId);
      }
      await tx.inviteAttempt.deleteMany({ where: { accountKey } });
      const member = await tx.member.findUniqueOrThrow({ where: { id: memberId }, select: { id: true, role: true } });
      return { kind: 'ok' as const, member };
    });

    // 트랜잭션 안에서 던지면 틀린 기록까지 되돌아가므로 밖에서 던진다.
    if (result.kind === 'ok') return result.member;
    if (result.kind === 'linked') {
      throw new ConflictException({ code: 'ACCOUNT_ALREADY_LINKED', message: '이미 다른 단원에게 연결된 계정이에요' });
    }
    if (result.kind === 'locked' || result.remaining <= 0) throw locked();
    throw new BadRequestException({
      code: ApiErrorCode.INVITE_CODE_INVALID,
      message: `코드가 맞지 않거나 만료됐어요. ${result.remaining}번 더 시도할 수 있어요.`,
    });
  }

  /** 남은 정보 작성 화면에 보여 줄 값 */
  async onboardingInfo(memberId: string): Promise<OnboardingInfo> {
    const member = await this.prisma.member.findUniqueOrThrow({
      where: { id: memberId },
      select: { name: true, kakaoTalkId: true, phoneEncrypted: true, part: { select: { name: true } } },
    });
    return {
      name: member.name,
      partName: member.part?.name ?? null,
      kakaoTalkId: member.kakaoTalkId,
      hasPhone: member.phoneEncrypted !== null,
    };
  }

  /** 남은 정보와 동의를 저장한다. 한 번만 할 수 있고, 전화번호를 비우면 있던 값을 둔다. */
  async completeOnboarding(memberId: string, input: z.output<typeof onboardingSchema>) {
    const { count } = await this.prisma.member.updateMany({
      where: { id: memberId, privacyConsentedAt: null },
      data: {
        kakaoTalkId: input.kakaoTalkId,
        ...(input.phone ? { phoneEncrypted: this.cipher.encrypt(input.phone) } : {}),
        privacyConsentedAt: new Date(),
      },
    });
    if (count === 0) {
      throw new ConflictException({ code: ApiErrorCode.MEMBER_STATE_INVALID, message: '이미 작성을 마쳤어요' });
    }
    await this.joined(memberId);
  }

  /** 운영진에게 가입을 알린다. 예약에 실패해도 가입은 성공으로 둔다. */
  private async joined(memberId: string) {
    try {
      await this.queue.schedule({
        type: 'MEMBER_JOINED',
        runAt: new Date(),
        dedupeKey: `MEMBER_JOINED:${memberId}`,
        payload: { memberId },
      });
    } catch (error) {
      this.logger.error(`가입 알림 예약 실패 (${error instanceof Error ? error.name : 'Error'})`);
    }
  }

  private async planJoined(job: NotificationJob): Promise<NotificationPlan> {
    const { memberId } = job.payload as { memberId: string };
    const member = await this.prisma.member.findUnique({
      where: { id: memberId },
      select: { name: true, part: { select: { name: true } } },
    });
    if (!member) return null;
    const staff = await this.prisma.member.findMany({
      where: { role: { in: [Role.STAFF, Role.ADMIN] }, status: MemberStatus.ACTIVE, id: { not: memberId } },
      select: { id: true },
    });
    return {
      memberIds: staff.map((s) => s.id),
      message: {
        title: '가입 완료',
        body: `${member.name} 단원${member.part ? `(${member.part.name})` : ''}이 가입을 마쳤어요.`,
        url: '/staff/invites',
      },
    };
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

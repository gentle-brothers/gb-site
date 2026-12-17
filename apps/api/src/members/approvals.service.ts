import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApiErrorCode,
  MemberApprovalAction,
  MemberStatus,
  matchesKoreanName,
  MemberType,
  type ApprovalCounts,
  type ApprovalDetail,
  type ApprovalListItem,
  type ApprovalTab,
  type MergeCandidate,
} from '@gentle-brothers/shared';
import { z } from 'zod';
import { PhoneCipher } from '../common/phone-cipher.js';
import type { Prisma } from '../generated/prisma/client.js';
import { movePushSubscriptions } from '../notifications/push-subscriptions.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MemberActivityService } from './member-activity.service.js';
import { recordMemberState } from './member-state-log.js';

const LIVE_STATUSES = [MemberStatus.ACTIVE, MemberStatus.ON_LEAVE];
const SEARCH_LIMIT = 50;
const HISTORY_LIMIT = 500;

/** 병합 로그에 남기는 값. 되돌릴 때 이 기록만 보고 원래대로 돌린다. */
const accountRef = z.object({ provider: z.string(), providerUserId: z.string() });
const movedSchema = z.object({
  accounts: z.array(accountRef),
  filledKakaoTalkId: z.boolean(),
  filledPhone: z.boolean(),
  /** 기존 단원에게 옮긴 알림 구독 */
  pushSubscriptionIds: z.array(z.string()).optional(),
});
const replacedSchema = z.array(accountRef);

const memberInclude = {
  part: { select: { name: true } },
  authAccounts: { select: { provider: true } },
} satisfies Prisma.MemberInclude;

const invalidState = (message: string) =>
  new ConflictException({ code: ApiErrorCode.APPROVAL_INVALID_STATE, message });

/** 가입 승인 (ST-01): 승인, 병합, 반려, 되돌리기와 목록. */
@Injectable()
export class ApprovalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: PhoneCipher,
    private readonly activity: MemberActivityService,
  ) {}

  // ── 조회 ──

  async list(tab: ApprovalTab): Promise<{ items: ApprovalListItem[]; counts: ApprovalCounts }> {
    const [waitingRows, rejectedRows, liveNames, rejectedBefore, done] = await Promise.all([
      this.prisma.member.findMany({
        where: { status: MemberStatus.PENDING, appliedAt: { not: null }, rejectedAt: null },
        include: memberInclude,
        orderBy: { appliedAt: 'desc' },
      }),
      this.prisma.member.findMany({
        where: { status: MemberStatus.PENDING, rejectedAt: { not: null } },
        include: memberInclude,
        orderBy: { rejectedAt: 'desc' },
      }),
      this.prisma.member.findMany({
        where: { status: { in: LIVE_STATUSES } },
        select: { name: true },
      }),
      this.prisma.memberApprovalLog.findMany({
        where: { action: MemberApprovalAction.REJECT },
        select: { memberId: true },
        distinct: ['memberId'],
      }),
      this.doneItems(),
    ]);

    const names = new Set(liveNames.map((m) => m.name));
    const reapplied = new Set(rejectedBefore.map((l) => l.memberId));
    const toItem = (m: (typeof waitingRows)[number]): ApprovalListItem => ({
      id: m.id,
      name: m.name,
      partName: m.part?.name ?? null,
      providers: m.authAccounts.map((a) => a.provider),
      appliedAt: m.appliedAt?.toISOString() ?? null,
      hasCandidate: names.has(m.name),
      reapplied: reapplied.has(m.id) && m.rejectedAt === null,
    });

    const counts = {
      waiting: waitingRows.length,
      rejected: rejectedRows.length,
      done: done.length,
    };
    const items =
      tab === 'waiting'
        ? waitingRows.map(toItem)
        : tab === 'rejected'
          ? rejectedRows.map(toItem)
          : done;
    return { items, counts };
  }

  /**
   * 처리 완료: 단원별 가장 최근 기록이 승인, 병합, 반려이고 지금 상태가 그 처리와 맞는 건.
   * 되돌렸거나(UNDO가 최근), 처리 뒤에 상태가 바뀌어 되돌릴 수 없는 건은 제외한다.
   */
  private async doneItems(): Promise<ApprovalListItem[]> {
    const logs = await this.prisma.memberApprovalLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: HISTORY_LIMIT,
      include: {
        member: { include: memberInclude },
        actor: { select: { name: true } },
        mergedInto: { select: { name: true, joinedYear: true } },
      },
    });

    const seen = new Set<string>();
    const items: ApprovalListItem[] = [];
    for (const log of logs) {
      if (seen.has(log.memberId)) continue;
      seen.add(log.memberId);
      if (log.action === MemberApprovalAction.UNDO) continue;
      const { member } = log;

      let summary: string;
      let providers: string[] = member.authAccounts.map((a) => a.provider);
      if (log.action === MemberApprovalAction.APPROVE) {
        if (!LIVE_STATUSES.includes(member.status as never)) continue;
        summary = '새 신입';
      } else if (log.action === MemberApprovalAction.MERGE) {
        if (member.status !== MemberStatus.LEFT || member.mergedIntoId !== log.mergedIntoId) continue;
        const target = log.mergedInto;
        summary = target
          ? `${target.name}${target.joinedYear ? `(입단 ${target.joinedYear})` : ''}`
          : '기존 단원';
        const moved = movedSchema.safeParse(log.movedAuthAccount);
        if (moved.success) providers = moved.data.accounts.map((a) => a.provider);
      } else {
        if (member.status !== MemberStatus.PENDING || !member.rejectedAt) continue;
        summary = log.reason ?? '';
      }

      items.push({
        id: member.id,
        name: member.name,
        partName: member.part?.name ?? null,
        providers,
        appliedAt: member.appliedAt?.toISOString() ?? null,
        hasCandidate: false,
        reapplied: false,
        processed: {
          action: log.action,
          summary,
          at: log.createdAt.toISOString(),
          actorName: log.actor.name,
        },
      });
    }
    return items;
  }

  async detail(id: string): Promise<ApprovalDetail> {
    const member = await this.prisma.member.findUnique({
      where: { id },
      include: memberInclude,
    });
    if (!member || (!member.appliedAt && !member.mergedIntoId)) throw new NotFoundException();

    const waiting = member.status === MemberStatus.PENDING && member.appliedAt !== null;
    const state = !waiting ? 'DONE' : member.rejectedAt ? 'REJECTED' : 'WAITING';

    const [rejectedBefore, candidates, providersFromLog] = await Promise.all([
      this.prisma.memberApprovalLog.count({
        where: { memberId: id, action: MemberApprovalAction.REJECT },
      }),
      state === 'WAITING'
        ? this.candidatesFor(member, { sameName: member.name })
        : Promise.resolve([]),
      this.movedProviders(member.id, member.mergedIntoId),
    ]);

    return {
      id: member.id,
      state,
      name: member.name,
      partName: member.part?.name ?? null,
      providers: providersFromLog ?? member.authAccounts.map((a) => a.provider),
      kakaoTalkId: member.kakaoTalkId,
      phone: member.phoneEncrypted ? this.cipher.decrypt(member.phoneEncrypted) : null,
      appliedAt: member.appliedAt?.toISOString() ?? null,
      privacyConsentedAt: member.privacyConsentedAt?.toISOString() ?? null,
      rejectReason: member.rejectedAt ? member.rejectReason : null,
      reapplied: rejectedBefore > 0 && !member.rejectedAt,
      candidates,
    };
  }

  /** 병합된 신청의 로그인 수단은 이제 기존 단원에게 있으므로, 처리 기록에서 가져온다. */
  private async movedProviders(memberId: string, mergedIntoId: string | null) {
    if (!mergedIntoId) return null;
    const log = await this.prisma.memberApprovalLog.findFirst({
      where: { memberId, action: MemberApprovalAction.MERGE, mergedIntoId },
      orderBy: { createdAt: 'desc' },
    });
    const moved = movedSchema.safeParse(log?.movedAuthAccount);
    return moved.success ? moved.data.accounts.map((a) => a.provider) : null;
  }

  /** 직접 검색. 활동, 휴단 단원 중 이름이 검색어와 맞는 단원이다. 초성 검색(ㅎㄱㄷ)도 된다. */
  async searchTargets(applicantId: string, q: string): Promise<MergeCandidate[]> {
    const applicant = await this.prisma.member.findUnique({
      where: { id: applicantId },
      select: { id: true, kakaoTalkId: true, phoneEncrypted: true },
    });
    if (!applicant) throw new NotFoundException();
    return this.candidatesFor(applicant, { search: q });
  }

  /**
   * 병합 후보. sameName이면 이름이 같은 단원만, search면 이름이 검색어와 맞는 단원(초성 포함)을 찾는다.
   * 로그인 수단이 없는 명단 단원을 먼저 보여 준다.
   */
  private async candidatesFor(
    applicant: { id: string; kakaoTalkId: string | null; phoneEncrypted: string | null },
    filter: { sameName: string } | { search: string },
  ): Promise<MergeCandidate[]> {
    const found = await this.prisma.member.findMany({
      where: {
        id: { not: applicant.id },
        status: { in: LIVE_STATUSES },
        ...('sameName' in filter && {
          name: { equals: filter.sameName, mode: 'insensitive' },
        }),
      },
      include: { ...memberInclude, _count: { select: { legacyAttendances: true } } },
      orderBy: { name: 'asc' },
      take: HISTORY_LIMIT,
    });
    // 초성 검색은 DB가 못 하므로 단원 수가 적다는 점을 이용해 서버에서 거른다.
    const rows = ('search' in filter
      ? found.filter((m) => matchesKoreanName(m.name, filter.search))
      : found
    ).slice(0, SEARCH_LIMIT);

    const applicantPhone = applicant.phoneEncrypted
      ? this.cipher.decrypt(applicant.phoneEncrypted)
      : null;
    return rows
      .map((m): MergeCandidate => ({
        id: m.id,
        name: m.name,
        partName: m.part?.name ?? null,
        memberType: m.memberType,
        status: m.status,
        joinedYear: m.joinedYear,
        providers: m.authAccounts.map((a) => a.provider),
        legacyAttendanceCount: m._count.legacyAttendances,
        kakaoTalkIdMatches:
          m.kakaoTalkId && applicant.kakaoTalkId ? m.kakaoTalkId === applicant.kakaoTalkId : null,
        phoneMatches:
          m.phoneEncrypted && applicantPhone
            ? this.cipher.decrypt(m.phoneEncrypted) === applicantPhone
            : null,
      }))
      .sort((a, b) => a.providers.length - b.providers.length);
  }

  // ── 처리 ──

  /** 새 신입으로 승인. 입단년도를 생략하면 승인한 해(한국 시간)로 채운다. */
  async approve(id: string, actorId: string, joinedYear?: number) {
    const year =
      joinedYear ??
      Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric' }).format(new Date()));
    return this.prisma.$transaction(async (tx) => {
      await this.markWaiting(tx, id, {
        status: MemberStatus.ACTIVE,
        memberType: MemberType.NEW,
        joinedYear: year,
      });
      await recordMemberState(
        tx,
        id,
        { status: MemberStatus.PENDING, memberType: MemberType.NEW },
        { status: MemberStatus.ACTIVE },
        actorId,
      );
      return this.log(tx, { memberId: id, action: MemberApprovalAction.APPROVE, actorId });
    });
  }

  async reject(id: string, actorId: string, reason: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.markWaiting(tx, id, { rejectReason: reason, rejectedAt: new Date() });
      return this.log(tx, { memberId: id, action: MemberApprovalAction.REJECT, actorId, reason });
    });
  }

  /**
   * 기존 단원과 병합. 신청자의 로그인 수단이 기존 단원으로 옮겨 가고, 신청용 단원은 LEFT가 된다.
   * 같은 종류의 로그인 수단이 이미 있으면 replaceExisting일 때만 기존 연결을 해제하고 진행한다.
   */
  async merge(id: string, actorId: string, targetId: string, replaceExisting: boolean) {
    return this.prisma.$transaction(async (tx) => {
      const applicant = await tx.member.findUnique({
        where: { id },
        include: { authAccounts: true },
      });
      this.assertWaiting(applicant);

      const target = await tx.member.findUnique({
        where: { id: targetId },
        include: { authAccounts: true },
      });
      if (!target || target.id === id || !LIVE_STATUSES.includes(target.status as never)) {
        throw new BadRequestException({
          code: ApiErrorCode.MERGE_TARGET_INVALID,
          message: '병합할 수 없는 단원이에요',
        });
      }

      const replaced = target.authAccounts.filter((t) =>
        applicant.authAccounts.some((a) => a.provider === t.provider),
      );
      if (replaced.length > 0 && !replaceExisting) {
        throw new ConflictException({
          code: ApiErrorCode.AUTH_ACCOUNT_CONFLICT,
          message: '같은 종류의 로그인 수단이 이미 연결돼 있어요. 교체 병합을 선택해 주세요',
          details: { providers: replaced.map((r) => r.provider) },
        });
      }

      // 승인 대기 상태를 먼저 선점해 같은 신청을 동시에 두 번 처리하지 못하게 한다.
      await this.markWaiting(tx, id, { status: MemberStatus.LEFT, mergedIntoId: target.id });

      for (const r of replaced) await tx.authAccount.delete({ where: { id: r.id } });
      await tx.authAccount.updateMany({
        where: { memberId: applicant.id },
        data: { memberId: target.id },
      });

      // 연락처는 기존 단원에게 없을 때만 신청서 값으로 채운다.
      const fillKakao = !target.kakaoTalkId && !!applicant.kakaoTalkId;
      const fillPhone = !target.phoneEncrypted && !!applicant.phoneEncrypted;
      if (fillKakao || fillPhone) {
        await tx.member.update({
          where: { id: target.id },
          data: {
            ...(fillKakao && { kakaoTalkId: applicant.kakaoTalkId }),
            ...(fillPhone && { phoneEncrypted: applicant.phoneEncrypted }),
          },
        });
      }

      // 신청자의 기존 세션을 끊어, 다시 로그인하면 기존 단원으로 들어가게 한다.
      await tx.refreshToken.updateMany({
        where: { memberId: applicant.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      // 알림을 켠 기기는 기존 단원의 것이 돼야 승인 결과와 이후 알림을 받는다.
      const pushSubscriptionIds = await movePushSubscriptions(tx, applicant.id, target.id);

      const ref = (a: { provider: string; providerUserId: string }) => ({
        provider: a.provider,
        providerUserId: a.providerUserId,
      });
      return this.log(tx, {
        memberId: id,
        action: MemberApprovalAction.MERGE,
        actorId,
        mergedIntoId: target.id,
        movedAuthAccount: {
          accounts: applicant.authAccounts.map(ref),
          filledKakaoTalkId: fillKakao,
          filledPhone: fillPhone,
          pushSubscriptionIds,
        },
        ...(replaced.length > 0 && { replacedAuthAccount: replaced.map(ref) }),
      });
    });
  }

  /** 가장 최근 처리를 되돌린다. 되돌린 기록(UNDO)도 이력에 남는다. */
  async undo(id: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const last = await tx.memberApprovalLog.findFirst({
        where: { memberId: id },
        orderBy: { createdAt: 'desc' },
      });
      if (!last || last.action === MemberApprovalAction.UNDO) {
        throw invalidState('되돌릴 처리가 없어요');
      }
      const member = await tx.member.findUnique({ where: { id } });
      if (!member) throw new NotFoundException();

      if (last.action === MemberApprovalAction.APPROVE) {
        if (!LIVE_STATUSES.includes(member.status as never)) {
          throw invalidState('승인 뒤에 상태가 바뀌어 되돌릴 수 없어요');
        }
        await this.assertNoRecords(id, last.createdAt);
        await tx.member.update({
          where: { id },
          data: { status: MemberStatus.PENDING, joinedYear: null },
        });
        await recordMemberState(tx, id, member, { status: MemberStatus.PENDING }, actorId);
      } else if (last.action === MemberApprovalAction.MERGE) {
        await this.undoMerge(tx, member, last);
      } else {
        if (member.status !== MemberStatus.PENDING || !member.rejectedAt) {
          throw invalidState('반려 뒤에 상태가 바뀌어 되돌릴 수 없어요');
        }
        await tx.member.update({
          where: { id },
          data: { rejectReason: null, rejectedAt: null },
        });
      }

      return this.log(tx, {
        memberId: id,
        action: MemberApprovalAction.UNDO,
        actorId,
        mergedIntoId: last.action === MemberApprovalAction.MERGE ? last.mergedIntoId : null,
        reason: last.action,
      });
    });
  }

  private async undoMerge(
    tx: Prisma.TransactionClient,
    applicant: { id: string; status: string; mergedIntoId: string | null },
    log: { createdAt: Date; mergedIntoId: string | null; movedAuthAccount: unknown; replacedAuthAccount: unknown },
  ) {
    const moved = movedSchema.safeParse(log.movedAuthAccount);
    const targetId = log.mergedIntoId;
    if (
      !moved.success ||
      !targetId ||
      applicant.status !== MemberStatus.LEFT ||
      applicant.mergedIntoId !== targetId
    ) {
      throw invalidState('병합 뒤에 상태가 바뀌어 되돌릴 수 없어요');
    }
    await this.assertNoRecords(targetId, log.createdAt);

    // 옮겼던 로그인 수단이 아직 그대로 기존 단원에게 있어야 돌려놓을 수 있다.
    for (const a of moved.data.accounts) {
      const moved1 = await tx.authAccount.updateMany({
        where: { provider: a.provider as never, providerUserId: a.providerUserId, memberId: targetId },
        data: { memberId: applicant.id },
      });
      if (moved1.count !== 1) throw invalidState('로그인 수단이 이미 바뀌어 되돌릴 수 없어요');
    }

    // 교체 병합으로 해제했던 기존 연결을 되살린다.
    const replaced = replacedSchema.safeParse(log.replacedAuthAccount ?? []);
    for (const r of replaced.success ? replaced.data : []) {
      const taken = await tx.authAccount.findUnique({
        where: { provider_providerUserId: { provider: r.provider as never, providerUserId: r.providerUserId } },
      });
      if (taken) throw invalidState('해제했던 로그인 수단을 다른 곳에서 쓰고 있어 되돌릴 수 없어요');
      await tx.authAccount.create({
        data: { provider: r.provider as never, providerUserId: r.providerUserId, memberId: targetId },
      });
    }

    await movePushSubscriptions(tx, targetId, applicant.id, moved.data.pushSubscriptionIds ?? []);

    // 병합 때 신청서 값으로 채웠던 연락처는 다시 비운다.
    if (moved.data.filledKakaoTalkId || moved.data.filledPhone) {
      await tx.member.update({
        where: { id: targetId },
        data: {
          ...(moved.data.filledKakaoTalkId && { kakaoTalkId: null }),
          ...(moved.data.filledPhone && { phoneEncrypted: null }),
        },
      });
    }

    await tx.member.update({
      where: { id: applicant.id },
      data: { status: MemberStatus.PENDING, mergedIntoId: null },
    });

    // 잘못 병합했던 경우 기존 단원 계정으로 들어와 있던 세션이 남지 않게 끊는다.
    await tx.refreshToken.updateMany({
      where: { memberId: targetId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  // ── 내부 ──

  /** 처리 이력을 남기고 그 id를 돌려준다. 알림은 부른 쪽이 이 id로 예약한다. */
  private async log(tx: Prisma.TransactionClient, data: Prisma.MemberApprovalLogUncheckedCreateInput) {
    const row = await tx.memberApprovalLog.create({ data });
    return row.id;
  }

  private assertWaiting(
    member: { status: string; appliedAt: Date | null; rejectedAt: Date | null } | null,
  ): asserts member is NonNullable<typeof member> {
    if (!member) throw new NotFoundException();
    if (member.status !== MemberStatus.PENDING || !member.appliedAt || member.rejectedAt) {
      throw invalidState('이미 처리됐거나 대기 중인 신청이 아니에요');
    }
  }

  /** 대기 중인 신청만 골라 바꾼다. 이미 처리됐거나 동시에 처리됐다면 409다. */
  private async markWaiting(
    tx: Prisma.TransactionClient,
    id: string,
    data: Prisma.MemberUpdateManyMutationInput & { mergedIntoId?: string },
  ) {
    const exists = await tx.member.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException();
    const { count } = await tx.member.updateMany({
      where: { id, status: MemberStatus.PENDING, appliedAt: { not: null }, rejectedAt: null },
      data,
    });
    if (count !== 1) throw invalidState('이미 처리됐거나 대기 중인 신청이 아니에요');
  }

  private async assertNoRecords(memberId: string, since: Date) {
    if (await this.activity.hasRecordsSince(memberId, since)) {
      throw new ConflictException({
        code: ApiErrorCode.APPROVAL_NOT_REVERTIBLE,
        message: '승인 뒤에 출석이나 투표 기록이 있어 되돌릴 수 없어요. 단원 상세에서 직접 고쳐 주세요',
      });
    }
  }
}

import { randomUUID } from 'node:crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ApiErrorCode,
  matchesKoreanName,
  MemberStatus,
  type ChangeMemberStatusRequest,
  type MemberCounts,
  type MemberDetail,
  type MemberListItem,
  type MemberListQuery,
  type MemberListResponse,
  updateMemberSchema,
  type UpdateMemberRequest,
} from '@gentle-brothers/shared';
import type { z } from 'zod';
import { PhoneCipher } from '../common/phone-cipher.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { recordMemberState } from './member-state-log.js';

const LIVE_STATUSES = [MemberStatus.ACTIVE, MemberStatus.ON_LEAVE];
/** 병합으로 끝난 신청용 단원은 목록, 상세에 나오지 않는다. */
const NOT_MERGED = { mergedIntoId: null } as const;

const listSelect = {
  id: true,
  name: true,
  partId: true,
  memberType: true,
  position: true,
  isPartLeader: true,
  status: true,
  joinedYear: true,
  joinedMonth: true,
  part: { select: { name: true, sortOrder: true } },
  _count: { select: { authAccounts: true } },
} satisfies Prisma.MemberSelect;

type ListRow = Prisma.MemberGetPayload<{ select: typeof listSelect }>;

const toListItem = (m: ListRow): MemberListItem => ({
  id: m.id,
  name: m.name,
  partId: m.partId,
  partName: m.part?.name ?? null,
  memberType: m.memberType,
  position: m.position,
  isPartLeader: m.isPartLeader,
  status: m.status,
  joinedYear: m.joinedYear,
  joinedMonth: m.joinedMonth,
  noLogin: m._count.authAccounts === 0,
});

/** updateMemberSchema를 통과한 뒤의 값 */
type ParsedUpdate = z.output<typeof updateMemberSchema>;

const notFound = () => new NotFoundException('단원을 찾을 수 없어요');

/** 단원 관리 (ST-02): 목록, 상세, 수정, 상태 변경, 로그인 수단 해제. 운영진 이상만 쓴다. */
@Injectable()
export class MemberManagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: PhoneCipher,
  ) {}

  // ── 조회 ──

  /** 단원 수가 적어 DB에서는 상태, 파트, 신분만 거르고, 이름 검색(초성 포함)은 서버에서 한다. */
  async list(query: MemberListQuery): Promise<MemberListResponse> {
    const [rows, grouped] = await Promise.all([
      this.prisma.member.findMany({
        where: {
          ...NOT_MERGED,
          status: { in: query.status },
          ...(query.partId && { partId: query.partId }),
          ...(query.memberType && { memberType: query.memberType }),
        },
        select: listSelect,
      }),
      this.prisma.member.groupBy({ by: ['status'], where: NOT_MERGED, _count: { _all: true } }),
    ]);

    const q = query.q?.trim();
    const items = rows
      .filter((m) => !q || matchesKoreanName(m.name, q))
      .sort(
        (a, b) =>
          (a.part?.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.part?.sortOrder ?? Number.MAX_SAFE_INTEGER) ||
          a.name.localeCompare(b.name, 'ko'),
      )
      .map(toListItem);

    const count = (status: MemberStatus) => grouped.find((g) => g.status === status)?._count._all ?? 0;
    const counts: MemberCounts = {
      active: count(MemberStatus.ACTIVE),
      onLeave: count(MemberStatus.ON_LEAVE),
      pending: count(MemberStatus.PENDING),
      left: count(MemberStatus.LEFT),
    };
    return { items, counts };
  }

  async detail(id: string): Promise<MemberDetail> {
    const m = await this.prisma.member.findFirst({
      where: { id, ...NOT_MERGED },
      select: {
        ...listSelect,
        role: true,
        kakaoTalkId: true,
        phoneEncrypted: true,
        authAccounts: { select: { id: true, provider: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
        legacyAttendances: { select: { date: true }, orderBy: { date: 'asc' } },
        legacyYearScores: { select: { year: true, score: true }, orderBy: { year: 'desc' } },
      },
    });
    if (!m) throw notFound();
    return {
      ...toListItem(m),
      role: m.role,
      kakaoTalkId: m.kakaoTalkId,
      phone: m.phoneEncrypted ? this.cipher.decrypt(m.phoneEncrypted) : null,
      authAccounts: m.authAccounts.map((a) => ({
        id: a.id,
        provider: a.provider,
        linkedAt: a.createdAt.toISOString(),
      })),
      legacyDates: m.legacyAttendances.map((l) => l.date.toISOString().slice(0, 10)),
      yearScores: m.legacyYearScores.map((s) => ({ year: s.year, score: Number(s.score) })),
    };
  }

  // ── 수정 ──

  async update(id: string, actorId: string, changes: UpdateMemberRequest) {
    // 스키마가 검증과 변환을 끝낸 값이다(전화번호는 숫자만, 빈 값은 null).
    const input = changes as ParsedUpdate;

    await this.prisma.$transaction(async (tx) => {
      const current = await tx.member.findFirst({
        where: { id, ...NOT_MERGED },
        select: { partId: true, isPartLeader: true, status: true, memberType: true },
      });
      if (!current) throw notFound();

      if (input.partId && input.partId !== current.partId) {
        const part = await tx.part.findUnique({ where: { id: input.partId }, select: { id: true } });
        if (!part) {
          throw new ConflictException({
            code: ApiErrorCode.PART_NOT_AVAILABLE,
            message: '없는 파트예요. 목록을 새로 불러와 주세요',
          });
        }
      }

      // 파트장은 파트마다 한 명이다. 파트장이 되거나 파트장인 채로 파트를 옮길 때 확인한다.
      const nextPartId = input.partId ?? current.partId;
      const nextLeader = input.isPartLeader ?? current.isPartLeader;
      if (nextLeader && nextPartId && (input.isPartLeader === true || input.partId)) {
        const other = await tx.member.findFirst({
          where: {
            partId: nextPartId,
            isPartLeader: true,
            status: { in: LIVE_STATUSES },
            id: { not: id },
            ...NOT_MERGED,
          },
          select: { name: true },
        });
        if (other) {
          throw new ConflictException({
            code: ApiErrorCode.PART_LEADER_TAKEN,
            message: '이 파트에는 이미 파트장이 있어요',
            details: { leaderName: other.name },
          });
        }
      }

      await tx.member.update({
        where: { id },
        data: {
          name: input.name,
          partId: input.partId,
          joinedYear: input.joinedYear,
          joinedMonth: input.joinedMonth,
          memberType: input.memberType,
          position: input.position,
          isPartLeader: input.isPartLeader,
          kakaoTalkId: input.kakaoTalkId,
          phoneEncrypted:
            input.phone === undefined ? undefined : input.phone === null ? null : this.cipher.encrypt(input.phone),
        },
      });

      await recordMemberState(tx, id, current, { memberType: input.memberType }, actorId);

      if (input.attendanceDates) {
        const dates = input.attendanceDates.map((d) => new Date(`${d}T00:00:00Z`));
        await tx.legacyAttendance.deleteMany({ where: { memberId: id, date: { notIn: dates } } });
        await tx.legacyAttendance.createMany({
          data: dates.map((date) => ({ memberId: id, date, createdById: actorId })),
          skipDuplicates: true,
        });
      }

      if (input.yearScores) {
        const years = input.yearScores.map((s) => s.year);
        await tx.legacyYearScore.deleteMany({ where: { memberId: id, year: { notIn: years } } });
        for (const s of input.yearScores) {
          const score = s.score.toFixed(1);
          await tx.legacyYearScore.upsert({
            where: { memberId_year: { memberId: id, year: s.year } },
            update: { score },
            create: { id: randomUUID(), memberId: id, year: s.year, score },
          });
        }
      }
    });
    return this.detail(id);
  }

  // ── 상태 ──

  /**
   * 활동, 휴단, 탈단으로 바꾼다. 탈단으로 바꾸면 로그인 세션(리프레시 토큰)을 모두 끊는다.
   * 인증 가드가 매 요청 DB 상태를 보므로 탈단 단원은 액세스 토큰이 남아 있어도 바로 막힌다.
   * 승인 대기 단원은 가입 승인에서 처리한다.
   */
  async changeStatus(id: string, actorId: string, { status }: ChangeMemberStatusRequest) {
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.member.findFirst({
        where: { id, ...NOT_MERGED },
        select: { status: true, memberType: true },
      });
      if (!current) throw notFound();
      if (current.status === MemberStatus.PENDING) {
        throw new ConflictException({
          code: ApiErrorCode.MEMBER_STATE_INVALID,
          message: '승인 대기 단원은 가입 승인에서 처리해 주세요',
        });
      }
      if (current.status === status) return;
      await tx.member.update({ where: { id }, data: { status } });
      await recordMemberState(tx, id, current, { status }, actorId);
      if (status === MemberStatus.LEFT) {
        await tx.refreshToken.updateMany({ where: { memberId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      }
    });
    return this.detail(id);
  }

  // ── 로그인 수단 ──

  /**
   * 로그인 수단 하나를 해제한다(계정 정지, 분실 대응). 이미 로그인한 기기도 끊도록 세션을 모두 폐기하고,
   * 누가 언제 해제했는지 남긴다. 마지막 하나를 해제하면 그 단원은 로그인할 수 없고, 본인이 다시 가입 신청하면 병합으로 연결한다.
   */
  async unlinkAccount(id: string, accountId: string, actorId: string) {
    await this.prisma.$transaction(async (tx) => {
      const account = await tx.authAccount.findFirst({
        where: { id: accountId, memberId: id },
        select: { id: true, provider: true },
      });
      if (!account) throw new NotFoundException('연결된 로그인 수단을 찾을 수 없어요');
      await tx.authAccount.delete({ where: { id: account.id } });
      await tx.refreshToken.updateMany({ where: { memberId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.authAccountUnlinkLog.create({ data: { memberId: id, actorId, provider: account.provider } });
    });
    return this.detail(id);
  }
}

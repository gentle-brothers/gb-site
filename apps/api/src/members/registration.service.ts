import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import {
  ApiErrorCode,
  BULK_MAX_ROWS,
  MEMBER_TYPE_BY_LABEL,
  MEMBER_TYPE_LABEL,
  formatJoinedAt,
  MemberStatus,
  parseJoinedAt,
  POSITION_BY_LABEL,
  POSITION_LABEL,
  registerMemberSchema,
  type BulkRegisterResponse,
  type BulkRow,
  type BulkRowResult,
  type DuplicateMember,
  type InviteDto,
  type InviteBulkRow,
  type inviteBulkSchema,
  nameSchema,
  todayKst,
  type MemberType,
  type Position,
} from '@gentle-brothers/shared';
import type { z } from 'zod';
import { PhoneCipher } from '../common/phone-cipher.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { InvitesService } from './invites.service.js';

type RegisterInput = z.infer<typeof registerMemberSchema>;
type Db = Prisma.TransactionClient | PrismaService;

/** 같은 이름과 파트인지 볼 때 쓰는 단원 상태. 탈단도 포함해 기록이 둘로 갈라지는 것을 막고, 병합으로 끝난 신청용 단원과 승인 대기는 뺀다. */
const DUPLICATE_STATUSES = [MemberStatus.ACTIVE, MemberStatus.ON_LEAVE, MemberStatus.LEFT];
const key = (name: string, partId: string) => `${name.trim().toLowerCase()}|${partId}`;

/**
 * 동시에 두 번 등록해도 중복이 생기지 않도록 등록은 이 잠금 안에서 확인하고 저장한다.
 * 잠금 함수가 void를 돌려주므로 $queryRaw가 아니라 $executeRaw로 실행한다(결과를 읽다가 실패한다).
 */
const LOCK_SQL = "SELECT pg_advisory_xact_lock(hashtext('member-registration'))";

interface Evaluation {
  response: BulkRegisterResponse;
  accepted: RegisterInput[];
}

/** 단원 등록 (ST-11, ST-12). 등록된 단원은 바로 활동 상태이고 로그인 수단이 없다. */
@Injectable()
export class RegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: PhoneCipher,
    private readonly invites: InvitesService,
  ) {}

  /** 같은 이름과 파트의 기존 단원 */
  async findDuplicates(name: string, partId: string, db: Db = this.prisma): Promise<DuplicateMember[]> {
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

  /** 한 명 등록. 초대 코드를 함께 발급한다. */
  async register(actorId: string, input: RegisterInput): Promise<{ id: string; invite: InviteDto }> {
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
        const duplicates = await this.findDuplicates(input.name, input.partId, tx);
        if (duplicates.length > 0) {
          throw new ConflictException({
            code: ApiErrorCode.MEMBER_DUPLICATE,
            message: '같은 이름과 파트의 단원이 이미 있어요',
            details: { duplicates },
          });
        }
      }

      const id = randomUUID();
      await this.insert(tx, actorId, [{ id, input }]);
      return { id, invite: await this.invites.issueWithin(tx, id, actorId) };
    });
  }

  /**
   * 일괄 등록. 행마다 검증해서 정상 행만 한 트랜잭션으로 저장하고, 중복(이미 있는 단원, 파일 안의 중복)은 건너뛴다.
   * 같은 요청을 다시 보내도 중복이 생기지 않는다. dryRun이면 저장하지 않고 결과만 돌려준다.
   */
  async bulk(
    actorId: string,
    request: { rows: Partial<BulkRow>[]; dryRun: boolean },
  ): Promise<BulkRegisterResponse> {
    if (request.rows.length > BULK_MAX_ROWS) {
      throw new BadRequestException({
        code: ApiErrorCode.BULK_TOO_MANY_ROWS,
        message: `한 번에 ${BULK_MAX_ROWS}행까지 등록할 수 있어요`,
      });
    }
    const rows: BulkRow[] = request.rows.map((r) => ({
      name: '',
      part: '',
      joinedAt: '',
      memberType: '',
      position: '',
      kakaoTalkId: '',
      phone: '',
      attendanceDates: '',
      ...r,
    }));

    if (request.dryRun) return (await this.evaluate(this.prisma, rows, true)).response;

    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(LOCK_SQL);
        const { response, accepted } = await this.evaluate(tx, rows, false);
        await this.insert(
          tx,
          actorId,
          accepted.map((input) => ({ id: randomUUID(), input })),
        );
        return response;
      },
      { timeout: 30_000 },
    );
  }

  /** 이름과 파트로 여러 명을 초대한다. 정상인 줄만 등록하고 7일 코드를 만든다. */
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
      const today = todayKst();
      const accepted: { index: number; id: string; input: RegisterInput }[] = [];
      const rows: InviteBulkRow[] = input.rows.map((row, index) => {
        const name = nameSchema.safeParse(row.name);
        if (!name.success) return { status: 'ERROR', reason: name.error.issues[0]!.message };
        if (!partIds.has(row.partId)) return { status: 'ERROR', reason: '파트를 골라 주세요' };
        const k = key(name.data, row.partId);
        if (taken.has(k)) return { status: 'DUPLICATE', reason: '이미 등록된 단원이에요' };
        taken.add(k);
        accepted.push({
          index,
          id: randomUUID(),
          input: registerMemberSchema.parse({
            name: name.data,
            partId: row.partId,
            memberType: input.memberType,
            joinedYear: Number(today.slice(0, 4)),
            joinedMonth: Number(today.slice(5, 7)),
          }),
        });
        return { status: 'OK' };
      });
      return { rows, accepted };
    };

    if (input.dryRun) return { rows: (await run(this.prisma)).rows };

    return this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(LOCK_SQL);
        const { rows, accepted } = await run(tx);
        await this.insert(tx, actorId, accepted);
        const invites = await this.invites.issueManyWithin(tx, accepted.map((a) => a.id), actorId);
        accepted.forEach((a, i) => (rows[a.index]!.invite = { ...invites[i]!, memberId: a.id }));
        return { rows };
      },
      { timeout: 30_000 },
    );
  }

  // ── 내부 ──

  /** 행 검증과 중복 판정. 저장은 하지 않는다. */
  private async evaluate(db: Db, rows: BulkRow[], dryRun: boolean): Promise<Evaluation> {
    const [parts, existing] = await Promise.all([
      db.part.findMany({ select: { id: true, name: true, isActive: true } }),
      db.member.findMany({
        where: { status: { in: DUPLICATE_STATUSES }, mergedIntoId: null, partId: { not: null } },
        select: { name: true, partId: true },
      }),
    ]);
    const partByName = new Map(parts.map((p) => [p.name.trim().toLowerCase(), p]));
    const taken = new Set(existing.map((m) => key(m.name, m.partId!)));

    const accepted: RegisterInput[] = [];
    const results: BulkRowResult[] = rows.map((row, i) => {
      const base = {
        index: i + 1,
        name: row.name.trim(),
        partName: row.part.trim(),
        joinedAt: row.joinedAt.trim(),
        memberType: '',
        position: '',
        attendanceCount: 0,
      };
      const parsed = this.parseRow(row, partByName);
      if ('error' in parsed) return { ...base, status: 'ERROR', reason: parsed.error };

      const { input, partIsActive } = parsed;
      const filled = {
        ...base,
        joinedAt: formatJoinedAt(input.joinedYear, input.joinedMonth),
        memberType: MEMBER_TYPE_LABEL[input.memberType as MemberType],
        position: POSITION_LABEL[input.position as Position],
        attendanceCount: input.attendanceDates.length,
      };
      const k = key(input.name, input.partId);
      if (taken.has(k)) return { ...filled, status: 'DUPLICATE', reason: '이미 등록된 단원이에요' };
      taken.add(k); // 파일 안에서 같은 단원이 또 나오면 뒤쪽 행이 중복이다.
      accepted.push(input);
      return { ...filled, status: 'OK', ...(partIsActive ? {} : { note: '비공개 파트' }) };
    });

    const count = (status: BulkRowResult['status']) => results.filter((r) => r.status === status).length;
    return {
      response: {
        dryRun,
        summary: { ok: count('OK'), duplicate: count('DUPLICATE'), error: count('ERROR') },
        rows: results,
      },
      accepted,
    };
  }

  /** 칸의 글자를 등록 입력으로 바꾼다. 실패하면 사용자에게 보여 줄 이유를 돌려준다(입력 값은 담지 않는다). */
  private parseRow(
    row: BulkRow,
    partByName: Map<string, { id: string; name: string; isActive: boolean }>,
  ): { input: RegisterInput; partIsActive: boolean } | { error: string } {
    if (!row.part.trim()) return { error: '파트를 입력해 주세요' };
    const part = partByName.get(row.part.trim().toLowerCase());
    if (!part) return { error: `없는 파트예요 (${row.part.trim()})` };

    if (!row.joinedAt.trim()) return { error: '입단년월을 입력해 주세요' };
    const joined = parseJoinedAt(row.joinedAt);
    if (!joined) return { error: '입단년월은 2023-03처럼 입력해 주세요' };

    const typeText = row.memberType.trim();
    const memberType =
      typeText === '' ? 'REGULAR' : (MEMBER_TYPE_BY_LABEL[typeText] ?? (typeText in MEMBER_TYPE_LABEL ? typeText : null));
    if (!memberType) return { error: '신분은 정단원 또는 신입으로 입력해 주세요' };

    const positionText = row.position.trim();
    const position =
      positionText === '' ? 'TUTTI' : (POSITION_BY_LABEL[positionText] ?? (positionText in POSITION_LABEL ? positionText : null));
    if (!position) return { error: '직책은 단원, 수석, 부수석, 악장 중에서 입력해 주세요' };

    const parsed = registerMemberSchema.safeParse({
      name: row.name,
      partId: part.id,
      joinedYear: joined.year,
      joinedMonth: joined.month,
      memberType,
      position,
      kakaoTalkId: row.kakaoTalkId,
      phone: row.phone,
      attendanceDates: row.attendanceDates.split(/[,;\s]+/).filter(Boolean),
    });
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? '입력을 확인해 주세요' };
    return { input: parsed.data, partIsActive: part.isActive };
  }

  /** 단원과 과거 출석, 연도별 점수를 저장한다. 연락처는 여기서 암호화한다. */
  private async insert(
    tx: Prisma.TransactionClient,
    actorId: string,
    items: { id: string; input: RegisterInput }[],
  ) {
    if (items.length === 0) return;
    await tx.member.createMany({
      data: items.map(({ id, input }) => ({
        id,
        name: input.name,
        partId: input.partId,
        joinedYear: input.joinedYear,
        joinedMonth: input.joinedMonth,
        memberType: input.memberType,
        position: input.position,
        status: MemberStatus.ACTIVE,
        kakaoTalkId: input.kakaoTalkId ?? null,
        phoneEncrypted: input.phone ? this.cipher.encrypt(input.phone) : null,
      })),
    });

    const attendances = items.flatMap(({ id, input }) =>
      input.attendanceDates.map((date) => ({
        memberId: id,
        date: new Date(`${date}T00:00:00Z`),
        createdById: actorId,
      })),
    );
    if (attendances.length > 0) await tx.legacyAttendance.createMany({ data: attendances });

    const scores = items.flatMap(({ id, input }) =>
      input.yearScores.map((s) => ({ memberId: id, year: s.year, score: s.score.toFixed(1) })),
    );
    if (scores.length > 0) await tx.legacyYearScore.createMany({ data: scores });
  }
}

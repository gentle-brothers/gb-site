import { Injectable, NotFoundException } from '@nestjs/common';
import type { AttendancePolicyDto, AttendancePolicyInput } from '@gentle-brothers/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

type PolicyRow = Prisma.AttendancePolicyGetPayload<object>;

const toDto = (row: PolicyRow): AttendancePolicyDto => ({
  id: row.id,
  lateAfterMin: row.lateAfterMin,
  earlyLeaveBeforeMin: row.earlyLeaveBeforeMin,
  promotionAttendCount: row.promotionAttendCount,
  scorePresent: Number(row.scorePresent),
  scoreLate: Number(row.scoreLate),
  scoreEarlyLeave: Number(row.scoreEarlyLeave),
  scoreLateAndEarly: Number(row.scoreLateAndEarly),
  effectiveFrom: row.effectiveFrom.toISOString(),
});

/** 값이 같으면 새 행을 만들지 않으려고 비교하는 항목들 */
const FIELDS = [
  'lateAfterMin',
  'earlyLeaveBeforeMin',
  'promotionAttendCount',
  'scorePresent',
  'scoreLate',
  'scoreEarlyLeave',
  'scoreLateAndEarly',
] as const;

/**
 * 출석 규칙 (ST-06).
 * 규칙을 고칠 때는 기존 행을 바꾸지 않고 새 행을 추가한다(effectiveFrom = 저장 시각).
 * 일정은 만들 때 그 시점의 규칙(policyId)을 가리키므로, 이미 만든 일정에는 그 당시 규칙이 그대로 적용된다.
 */
@Injectable()
export class AttendancePolicyService {
  constructor(private readonly prisma: PrismaService) {}

  /** 지금 적용 중인 규칙 행. 일정을 만들 때 policyId를 정하는 데도 쓴다. */
  async findCurrentRow(db: Pick<PrismaService, 'attendancePolicy'> = this.prisma): Promise<PolicyRow> {
    const row = await db.attendancePolicy.findFirst({
      where: { effectiveFrom: { lte: new Date() } },
      orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }],
    });
    // 시드로 기본 규칙을 만들기 때문에 없을 수 없다. 없으면 시드를 안 돌린 환경이다.
    if (!row) throw new NotFoundException('출석 규칙이 없어요. 시드를 먼저 실행해 주세요');
    return row;
  }

  async getCurrent(): Promise<AttendancePolicyDto> {
    return toDto(await this.findCurrentRow());
  }

  /** 새 규칙을 저장한다. 현재 규칙과 값이 모두 같으면 새로 만들지 않고 현재 규칙을 돌려준다. */
  async save(input: AttendancePolicyInput): Promise<AttendancePolicyDto> {
    const current = await this.findCurrentRow();
    const same = FIELDS.every((field) => Number(current[field]) === input[field]);
    if (same) return toDto(current);

    const created = await this.prisma.attendancePolicy.create({
      data: {
        lateAfterMin: input.lateAfterMin,
        earlyLeaveBeforeMin: input.earlyLeaveBeforeMin,
        promotionAttendCount: input.promotionAttendCount,
        // Decimal(3,1)에는 문자열로 넘겨 부동소수점 오차를 피한다.
        scorePresent: input.scorePresent.toFixed(1),
        scoreLate: input.scoreLate.toFixed(1),
        scoreEarlyLeave: input.scoreEarlyLeave.toFixed(1),
        scoreLateAndEarly: input.scoreLateAndEarly.toFixed(1),
        effectiveFrom: new Date(),
      },
    });
    return toDto(created);
  }
}

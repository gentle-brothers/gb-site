import { z } from 'zod';
import type { MemberType, Position } from './index.js';
import { NAME_MAX_LENGTH } from './member-fields.js';

/** 입단년월, 과거 출석 날짜, 연도별 점수에 쓸 수 있는 가장 이른 연도 */
export const MIN_RECORD_YEAR = 2007;
export const BULK_MAX_ROWS = 200;
export const MAX_LEGACY_DATES = 200;

export const MEMBER_TYPE_LABEL: Record<MemberType, string> = {
  REGULAR: '정단원',
  NEW: '신입',
};
export const POSITION_LABEL: Record<Position, string> = {
  CONCERTMASTER: '악장',
  PRINCIPAL: '수석',
  ASSISTANT_PRINCIPAL: '부수석',
  TUTTI: '단원',
};

/** 오늘 날짜(한국 시간) YYYY-MM-DD */
export function todayKst(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now);
}

/** 달력에 있는 날짜인지(2024-02-30은 아니다). */
export function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

const currentYear = () => Number(todayKst().slice(0, 4));

export const nameSchema = z
  .string()
  .trim()
  .min(1, { error: '이름을 입력해 주세요' })
  .max(NAME_MAX_LENGTH, { error: `이름은 ${NAME_MAX_LENGTH}자까지 입력할 수 있어요` });

export const joinedYearSchema = z
  .number({ error: '입단년월을 골라 주세요' })
  .int({ error: '입단년월을 골라 주세요' })
  .min(MIN_RECORD_YEAR, { error: `${MIN_RECORD_YEAR}년 이후로 입력해 주세요` });

export const joinedMonthSchema = z
  .number({ error: '입단년월을 골라 주세요' })
  .int({ error: '입단년월을 골라 주세요' })
  .min(1, { error: '월은 1~12로 입력해 주세요' })
  .max(12, { error: '월은 1~12로 입력해 주세요' });

/** 입단년월이 이번 달 이후(미래)인지 */
export const isFutureMonth = (year: number, month: number) => {
  const today = todayKst();
  return year * 12 + month > Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7));
};

/** 과거 출석 날짜. 앱 도입 전 날짜이므로 오늘 이후는 받지 않는다. */
export const legacyDateSchema = z
  .string()
  .trim()
  .refine(isRealDate, { error: '날짜는 2024-03-09 형식으로 입력해 주세요' })
  .refine((v) => v <= todayKst(), { error: '오늘 이후 날짜는 입력할 수 없어요' })
  .refine((v) => Number(v.slice(0, 4)) >= MIN_RECORD_YEAR, {
    error: `${MIN_RECORD_YEAR}년 이후 날짜만 입력할 수 있어요`,
  });

export const legacyDatesSchema = z
  .array(legacyDateSchema)
  .max(MAX_LEGACY_DATES, { error: `출석 날짜는 ${MAX_LEGACY_DATES}개까지 입력할 수 있어요` })
  .transform((dates) => [...new Set(dates)].sort());

/** 앱 도입 전 연도별 점수 (참고용). 소수 첫째 자리까지. */
export const yearScoreSchema = z.object({
  year: joinedYearSchema.refine((year) => year <= currentYear(), { error: '올해까지만 입력할 수 있어요' }),
  score: z
    .number({ error: '점수를 숫자로 입력해 주세요' })
    .min(0, { error: '점수는 0 이상이어야 해요' })
    .max(999.9, { error: '점수가 너무 커요' })
    .refine((v) => Number(v.toFixed(1)) === v, { error: '점수는 소수 첫째 자리까지 입력할 수 있어요' }),
});

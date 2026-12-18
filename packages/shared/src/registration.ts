import { z } from 'zod';
import type { MemberType, Position } from './index.js';
import { KAKAO_TALK_ID_MAX_LENGTH, NAME_MAX_LENGTH, phoneSchema } from './member-fields.js';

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

const invert = <K extends string>(labels: Record<K, string>) =>
  Object.fromEntries(Object.entries(labels).map(([k, v]) => [v, k])) as Record<string, K>;
export const MEMBER_TYPE_BY_LABEL = invert(MEMBER_TYPE_LABEL);
export const POSITION_BY_LABEL = invert(POSITION_LABEL);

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

/**
 * 입단년월 글자(2023-03, 2023.3, 2023년 3월, 202303)를 읽는다. 읽지 못하면 null.
 * 연도와 월 범위, 미래 여부는 여기서 보지 않는다.
 */
export function parseJoinedAt(text: string): { year: number; month: number } | null {
  const m = text.trim().match(/^(\d{4})\s*(?:[-./]|년)?\s*(\d{1,2})\s*월?$/);
  return m ? { year: Number(m[1]), month: Number(m[2]) } : null;
}

/** 2023.03 형태의 표시 글자 */
export const formatJoinedAt = (year: number | null, month: number | null) =>
  year === null ? '' : month === null ? `${year}` : `${year}.${String(month).padStart(2, '0')}`;

const kakaoSchema = z
  .string()
  .trim()
  .max(KAKAO_TALK_ID_MAX_LENGTH, {
    error: `카카오톡 ID는 ${KAKAO_TALK_ID_MAX_LENGTH}자까지 입력할 수 있어요`,
  })
  .transform((v) => (v === '' ? undefined : v))
  .optional();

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

/** 단원 한 명 등록 (ST-11) */
export const registerMemberSchema = z
  .object({
  name: nameSchema,
  partId: z.uuid({ error: '파트를 골라 주세요' }),
  joinedYear: joinedYearSchema,
  joinedMonth: joinedMonthSchema,
  memberType: z.enum(['REGULAR', 'NEW']).default('REGULAR'),
  position: z.enum(['CONCERTMASTER', 'PRINCIPAL', 'ASSISTANT_PRINCIPAL', 'TUTTI']).default('TUTTI'),
  kakaoTalkId: kakaoSchema,
  phone: phoneSchema,
  attendanceDates: legacyDatesSchema.default([]),
  yearScores: z
    .array(yearScoreSchema)
    .max(30)
    .refine((list) => new Set(list.map((s) => s.year)).size === list.length, {
      error: '같은 연도를 두 번 입력할 수 없어요',
    })
    .default([]),
  /** 같은 이름과 파트의 단원이 있어도 등록한다. */
  allowDuplicate: z.boolean().default(false),
  })
  .refine((v) => !isFutureMonth(v.joinedYear, v.joinedMonth), {
    path: ['joinedYear'],
    error: '입단년월이 미래예요',
  });
export type RegisterMemberRequest = z.input<typeof registerMemberSchema>;

export const duplicateQuerySchema = z.object({
  name: z.string().trim().min(1).max(NAME_MAX_LENGTH),
  partId: z.uuid(),
});

export interface DuplicateMember {
  id: string;
  name: string;
  partName: string | null;
  status: string;
  joinedYear: number | null;
  joinedMonth: number | null;
}

/** 일괄 등록의 한 행. 파일에서 읽은 글자 그대로 보내고 검증은 서버가 한다. */
export const bulkRowSchema = z.object({
  name: z.string().default(''),
  part: z.string().default(''),
  joinedAt: z.string().default(''),
  memberType: z.string().default(''),
  position: z.string().default(''),
  kakaoTalkId: z.string().default(''),
  phone: z.string().default(''),
  attendanceDates: z.string().default(''),
});
export type BulkRow = z.infer<typeof bulkRowSchema>;

/** 행 수 제한은 스키마가 아니라 서버가 BULK_TOO_MANY_ROWS로 따로 거절한다(메시지를 구분하려고). */
export const bulkRegisterSchema = z.object({
  rows: z.array(bulkRowSchema).min(1, { error: '등록할 행이 없어요' }),
  /** true면 저장하지 않고 행별 결과만 미리 본다. */
  dryRun: z.boolean().default(false),
});
export type BulkRegisterRequest = z.input<typeof bulkRegisterSchema>;

export type BulkRowStatus = 'OK' | 'DUPLICATE' | 'ERROR';

export interface BulkRowResult {
  /** 1부터 시작하는 행 번호(머리글 제외) */
  index: number;
  status: BulkRowStatus;
  /** 오류 이유, 중복 이유 */
  reason?: string;
  /** 정상이지만 알려 줄 것(비공개 파트 등) */
  note?: string;
  name: string;
  partName: string;
  /** 2023.03 형태. 읽지 못한 칸은 입력 그대로 */
  joinedAt: string;
  memberType: string;
  position: string;
  attendanceCount: number;
}

export interface BulkRegisterResponse {
  dryRun: boolean;
  summary: { ok: number; duplicate: number; error: number };
  rows: BulkRowResult[];
}

export const BULK_COLUMNS = [
  '이름',
  '파트',
  '입단년월',
  '신분',
  '직책',
  '카카오톡 ID',
  '전화번호',
  '출석일',
] as const;

// ── 붙여넣기와 CSV 읽기, 내보내기 ──

/** 탭이나 쉼표로 나뉜 글을 행과 칸으로 나눈다. 따옴표, 줄바꿈 안의 칸, BOM, 윈도 줄바꿈을 처리한다. */
export function parseDelimited(text: string): string[][] {
  const source = text.replace(/^﻿/, '');
  const firstLine = source.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = firstLine.includes('\t') ? '\t' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    row.push(cell);
    cell = '';
  };
  const endRow = () => {
    endCell();
    if (row.some((c) => c.trim() !== '')) rows.push(row.map((c) => c.trim()));
    row = [];
  };

  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === delimiter) endCell();
    else if (ch === '\n') endRow();
    else if (ch !== '\r') cell += ch;
  }
  endRow();
  return rows;
}

/** 읽은 칸들을 일괄 등록 행으로 바꾼다. 첫 줄이 머리글(이름)이면 건너뛴다. */
export function rowsFromCells(cells: string[][]): BulkRow[] {
  const body = cells[0]?.[0]?.replace(/\s/g, '') === '이름' ? cells.slice(1) : cells;
  return body.map(([name, part, joinedAt, memberType, position, kakaoTalkId, phone, attendanceDates]) => ({
    name: name ?? '',
    part: part ?? '',
    joinedAt: joinedAt ?? '',
    memberType: memberType ?? '',
    position: position ?? '',
    kakaoTalkId: kakaoTalkId ?? '',
    phone: phone ?? '',
    attendanceDates: attendanceDates ?? '',
  }));
}

/** 엑셀이 수식으로 읽지 않도록 =, +, -, @로 시작하는 칸 앞에 작은따옴표를 붙인다. */
const safeCell = (value: string) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value);

export function toCsv(rows: string[][]): string {
  return rows
    .map((r) =>
      r
        .map((c) => {
          const v = safeCell(c);
          return /[",\n\r]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v;
        })
        .join(','),
    )
    .join('\r\n');
}

/** 양식 CSV. 머리글과 예시 두 줄. */
export function bulkTemplateCsv(): string {
  return toCsv([
    [...BULK_COLUMNS],
    ['홍길동', '첼로', '2023-03', '정단원', '단원', '', '', '2024-03-09, 2024-03-16'],
    ['김서연', '플루트', '2024-03', '신입', '단원', '', '', ''],
  ]);
}

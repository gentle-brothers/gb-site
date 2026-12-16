import { z } from 'zod';
import type { EventTargetScope, EventType } from './index.js';
import type { PieceDto } from './concerts.js';
import type { PartSection } from './parts.js';
import type { PartGroupOption } from './part-groups.js';
import type { VenueOption } from './venues.js';

export const EVENT_TITLE_MAX_LENGTH = 50;
export const EVENT_MEMO_MAX_LENGTH = 500;

const dateTime = (message: string) => z.iso.datetime({ offset: true, error: message });

const uniqueIds = (message: string) =>
  z
    .array(z.uuid())
    .default([])
    .refine((ids) => new Set(ids).size === ids.length, { error: message });

/** 1부 또는 2부. partIds가 비어 있으면 일정 대상 전체가 참석한다. */
const segmentSchema = z
  .object({
    partIds: uniqueIds('같은 파트를 두 번 고를 수 없어요'),
    runThrough: z.boolean().default(true),
    pieceIds: uniqueIds('같은 곡을 두 번 고를 수 없어요'),
  })
  .refine((v) => v.runThrough || v.pieceIds.length > 0, {
    error: '연습할 곡을 하나 이상 골라 주세요',
    path: ['pieceIds'],
  });

/** 1부·2부로 나눈 연습 */
const splitSchema = z.object({
  secondStartsAt: dateTime('2부 시작 시각을 입력해 주세요'),
  first: segmentSchema,
  second: segmentSchema,
});
export type EventSplit = z.infer<typeof splitSchema>;
export type EventSegment = EventSplit['first'];

/**
 * 일정 입력 (ST-04). 만들기와 수정이 같은 모양이다(수정은 전체를 다시 보낸다).
 * 시각은 시간대를 붙인 ISO 문자열로 주고받는다. 화면은 Asia/Seoul(+09:00)로 입력한다.
 */
export const eventInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, { error: '제목을 입력해 주세요' })
      .max(EVENT_TITLE_MAX_LENGTH, { error: `제목은 ${EVENT_TITLE_MAX_LENGTH}자까지 입력할 수 있어요` }),
    type: z.enum(['REHEARSAL', 'CONCERT', 'MT', 'ETC'], { error: '종류를 골라 주세요' }),
    startsAt: dateTime('날짜와 시작 시각을 입력해 주세요'),
    endsAt: dateTime('종료 시각을 입력해 주세요'),
    venueId: z.uuid({ error: '장소를 골라 주세요' }),
    targetScope: z.enum(['ALL', 'PARTS']),
    /** 파트 일정의 대상 파트. 묶음은 화면에서 파트로 펼쳐 보낸다. */
    partIds: z
      .array(z.uuid())
      .default([])
      .refine((ids) => new Set(ids).size === ids.length, { error: '같은 파트를 두 번 고를 수 없어요' }),
    memo: z
      .string()
      .trim()
      .max(EVENT_MEMO_MAX_LENGTH, { error: `메모는 ${EVENT_MEMO_MAX_LENGTH}자까지 입력할 수 있어요` })
      .default(''),
    /** 연습(REHEARSAL)만 쓴다. 공연의 전체 곡을 연습한다. */
    runThrough: z.boolean().default(true),
    /** runThrough가 아닐 때의 연습곡 */
    pieceIds: z
      .array(z.uuid())
      .default([])
      .refine((ids) => new Set(ids).size === ids.length, { error: '같은 곡을 두 번 고를 수 없어요' }),
    /** 연습을 1부·2부로 나눈다. 있으면 runThrough, pieceIds 대신 부별 값을 쓴다. */
    split: splitSchema.nullable().default(null),
  })
  .refine((v) => Date.parse(v.endsAt) > Date.parse(v.startsAt), {
    error: '종료 시각은 시작 시각보다 늦어야 해요',
    path: ['endsAt'],
  })
  .refine((v) => v.targetScope === 'ALL' || v.partIds.length > 0, {
    error: '대상 파트를 하나 이상 골라 주세요',
    path: ['partIds'],
  })
  .refine((v) => !v.split || v.type === 'REHEARSAL', {
    error: '연습만 1부·2부로 나눌 수 있어요',
    path: ['split'],
  })
  .refine(
    (v) =>
      !v.split ||
      (Date.parse(v.split.secondStartsAt) > Date.parse(v.startsAt) &&
        Date.parse(v.split.secondStartsAt) < Date.parse(v.endsAt)),
    { error: '2부 시작은 시작과 종료 사이여야 해요', path: ['split', 'secondStartsAt'] },
  )
  .refine((v) => v.type !== 'REHEARSAL' || v.split || v.runThrough || v.pieceIds.length > 0, {
    error: '연습할 곡을 하나 이상 골라 주세요',
    path: ['pieceIds'],
  });
export type EventInput = z.infer<typeof eventInputSchema>;

/** 한 번에 만들 수 있는 연습 수 */
export const BULK_EVENT_MAX = 60;

/** 연습 일괄 등록 (ST-04). 회차마다 일정 하나를 그대로 보낸다. 하나라도 잘못되면 아무것도 만들지 않는다. */
export const eventBulkSchema = z.object({
  events: z
    .array(eventInputSchema)
    .min(1, { error: '날짜를 하나 이상 골라 주세요' })
    .max(BULK_EVENT_MAX, { error: `한 번에 ${BULK_EVENT_MAX}개까지 만들 수 있어요` })
    .refine((events) => events.every((e) => e.type === 'REHEARSAL'), {
      error: '연습만 한 번에 만들 수 있어요',
    }),
});
export type EventBulkInput = z.infer<typeof eventBulkSchema>;

/** 제목 규칙에 넣을 수 있는 변수 */
export const BULK_TITLE_TOKENS = { seq: '{순번}', date: '{날짜}', text: '{직접 입력}' } as const;

/**
 * 제목 규칙을 회차 제목으로. 날짜는 'YYYY-MM-DD'를 '1/5'로 넣고,
 * 직접 입력이 비어 생기는 겹친 공백은 지운다.
 */
export function buildBulkTitle(
  template: string,
  { seq, date, text }: { seq: number; date: string; text: string },
): string {
  return template
    .replaceAll(BULK_TITLE_TOKENS.seq, String(seq))
    .replaceAll(BULK_TITLE_TOKENS.date, `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`)
    .replaceAll(BULK_TITLE_TOKENS.text, text.trim())
    .replace(/\s+/g, ' ')
    .trim();
}

export interface EventDto {
  id: string;
  title: string;
  type: EventType;
  targetScope: EventTargetScope;
  startsAt: string;
  endsAt: string;
  venue: { id: string; name: string };
  parts: { id: string; name: string }[];
  memo: string;
  /** 연습곡을 고른 공연과 그 공연의 전체 곡. 연습이 아니면 null */
  concert: { id: string; name: string; pieces: PieceDto[] } | null;
  runThrough: boolean;
  pieceIds: string[];
  /** 1부·2부로 나눈 연습이면 부별 구성 */
  split: EventSplit | null;
}

/** 일정 화면에서 쓸 선택지와 내가 할 수 있는 일 */
export interface EventFormOptions {
  /** 전체 대상 일정을 만들 수 있다(운영진, 관리자) */
  canCreateAll: boolean;
  /** 파트 일정을 만들 수 있다(파트장, 악장, 수석, 부수석, 관리자) */
  canCreateParts: boolean;
  /** 파트 일정에 반드시 들어가야 하는 내 파트. 관리자는 제한이 없어 null */
  requiredPart: { id: string; name: string } | null;
  venues: VenueOption[];
  parts: { id: string; name: string; section: PartSection | null; isActive: boolean }[];
  groups: PartGroupOption[];
  /** 새 연습의 곡을 고를 준비 중인 공연. 없으면 null */
  concert: { id: string; name: string; pieces: PieceDto[] } | null;
}

/**
 * 단원 한 명의 출석 기준 시각. 1부·2부로 나눈 연습은 자기 파트가 참석하는 첫 부의 시작부터
 * 마지막 부의 끝까지다. 파트가 없으면 일정 전체, 어느 부에도 없으면 null.
 * 일정 대상인지는 따로 확인한다.
 */
export function memberWindow(
  event: {
    startsAt: string;
    endsAt: string;
    split: { secondStartsAt: string; first: { partIds: string[] }; second: { partIds: string[] } } | null;
  },
  partId: string | null,
): { startsAt: string; endsAt: string } | null {
  const { startsAt, endsAt, split } = event;
  if (!split || !partId) return { startsAt, endsAt };
  const attends = (segment: { partIds: string[] }) =>
    segment.partIds.length === 0 || segment.partIds.includes(partId);
  const first = attends(split.first);
  const second = attends(split.second);
  if (!first && !second) return null;
  return {
    startsAt: first ? startsAt : split.secondStartsAt,
    endsAt: second ? endsAt : split.secondStartsAt,
  };
}

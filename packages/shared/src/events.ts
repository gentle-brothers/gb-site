import { z } from 'zod';
import type {
  AttendanceStatus,
  EventTargetScope,
  EventType,
  MemberStatus,
  MemberType,
  VoteResponse,
} from './index.js';
import type { PieceDto } from './concerts.js';
import type { VoteNudgeResult } from './votes.js';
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

/** 뒤풀이 채팅방 링크로 받는 카카오톡 주소. 오픈채팅방과 팀채팅 */
export const CHAT_URL_HOSTS = ['open.kakao.com', 'invite.kakao.com'] as const;

/** 카카오톡 채팅방(오픈채팅방, 팀채팅) 주소인지 */
export const isChatUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (CHAT_URL_HOSTS as readonly string[]).includes(url.hostname) && url.pathname.length > 1;
  } catch {
    return false;
  }
};

/** 뒤풀이를 둘 수 있는 일정 종류 */
export const AFTER_PARTY_TYPES: readonly EventType[] = ['REHEARSAL', 'ETC'];

/** 뒤풀이. 종료 시각은 없고, 장소는 나중에 채울 수 있다. 장소 목록에는 남기지 않는다. */
const afterPartySchema = z.object({
  startsAt: dateTime('뒤풀이 시작 시각을 입력해 주세요'),
  place: z
    .object({
      name: z.string().trim().min(1, { error: '뒤풀이 장소 이름을 입력해 주세요' }).max(100),
      address: z.string().trim().min(1, { error: '뒤풀이 장소 주소를 검색해 주세요' }).max(200),
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    })
    .nullable()
    .default(null),
  /** 참석으로 응답한 단원에게만 보인다. */
  chatUrl: z
    .string()
    .trim()
    .max(300)
    .refine(isChatUrl, { error: '카카오톡 오픈채팅방(open.kakao.com)이나 팀채팅(invite.kakao.com) 주소만 넣을 수 있어요' })
    .nullable()
    .default(null),
});
export type AfterPartyInput = z.infer<typeof afterPartySchema>;

/** 뒤풀이 참석 응답 */
export const afterPartyResponseSchema = z.object({ attending: z.boolean() });
export type AfterPartyResponseInput = z.infer<typeof afterPartyResponseSchema>;

/** 일정 상세의 뒤풀이 응답 현황 */
export interface AfterPartyStatus {
  myResponse: boolean | null;
  /** 지금 내가 응답할 수 있는지(대상이고 당일이 지나지 않음) */
  canRespond: boolean;
  /** 참석한 단원. 신청한 순서 */
  attendees: { name: string; partName: string | null; isMe: boolean }[];
  absent: number;
  /** 미응답자에게 알림을 보낼 수 있는 사람에게만. waiting은 미응답 대상 수 */
  nudge: { last: VoteNudgeResult | null; waiting: number } | null;
  /** 채팅방 링크를 눌렀는지. 알림을 보낼 수 있는 사람에게만, 링크가 있을 때만 */
  chat: {
    clicked: number;
    notClicked: { name: string; partName: string | null }[];
    last: VoteNudgeResult | null;
  } | null;
}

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
    /** 연습이 아닌 전체 대상 일정만 쓴다. 입장/퇴장을 받고 출석 점수에 반영한다. */
    countsAttendance: z.boolean().default(false),
    /** 연습(REHEARSAL)만 쓴다. 공연의 전체 곡을 연습한다. */
    runThrough: z.boolean().default(true),
    /** runThrough가 아닐 때의 연습곡 */
    pieceIds: z
      .array(z.uuid())
      .default([])
      .refine((ids) => new Set(ids).size === ids.length, { error: '같은 곡을 두 번 고를 수 없어요' }),
    /** 연습을 1부·2부로 나눈다. 있으면 runThrough, pieceIds 대신 부별 값을 쓴다. */
    split: splitSchema.nullable().default(null),
    /** 연습, 기타만 쓴다. */
    afterParty: afterPartySchema.nullable().default(null),
  })
  .refine((v) => !v.afterParty || AFTER_PARTY_TYPES.includes(v.type), {
    error: '연습과 기타 일정에만 뒤풀이를 둘 수 있어요',
    path: ['afterParty'],
  })
  .refine(
    (v) => {
      if (!v.afterParty) return true;
      const after = Date.parse(v.afterParty.startsAt) - Date.parse(v.startsAt);
      return after >= 0 && after < 36 * 3600_000;
    },
    { error: '뒤풀이는 일정이 시작한 뒤여야 해요', path: ['afterParty'] },
  )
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
  /** 연습이 아닌 일정의 '출석 점수 반영'. 연습은 항상 false */
  countsAttendance: boolean;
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
  /** 뒤풀이가 없으면 null */
  afterParty: AfterPartyInput | null;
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
  /** 지난 뒤풀이의 채팅방 링크(최근 순). 다시 고를 수 있다. */
  afterPartyLinks: { url: string; label: string }[];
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

const kstClock = (iso: string) => new Date(Date.parse(iso) + 9 * 3600_000).toISOString().slice(11, 16);

/** 종일 일정은 한국 시간 0시에 시작해 23:59에 끝나게 저장한다. */
export const ALL_DAY_TIME = { start: '00:00', end: '23:59' } as const;

export const isAllDay = ({ startsAt, endsAt }: { startsAt: string; endsAt: string }) =>
  kstClock(startsAt) === ALL_DAY_TIME.start && kstClock(endsAt) === ALL_DAY_TIME.end;

/** 일정 목록 조회. from 이후에 끝나고 to 전에 시작하는 일정을 시작이 가까운 순으로 준다. */
export const eventListQuerySchema = z
  .object({
    from: dateTime('조회 시작 시각이 필요해요'),
    to: dateTime('조회 종료 시각이 필요해요'),
    cursor: z.uuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .refine((v) => Date.parse(v.to) > Date.parse(v.from), { error: '조회 기간이 잘못됐어요', path: ['to'] });
export type EventListQuery = z.infer<typeof eventListQuerySchema>;

/**
 * 일정 대상인지 (설계서 6.1). 투표, 입장, 알림, 출석 통계는 모두 대상인 단원만 센다.
 * 활동 중이고, 정단원이거나 연습이고, 전체 일정이거나 대상 파트여야 한다.
 */
export function isEventTarget(
  event: { type: EventType; targetScope: EventTargetScope; partIds: string[] },
  member: { status: MemberStatus; memberType: MemberType; partId: string | null },
): boolean {
  if (member.status !== 'ACTIVE') return false;
  if (member.memberType !== 'REGULAR' && event.type !== 'REHEARSAL') return false;
  return event.targetScope === 'ALL' || (member.partId !== null && event.partIds.includes(member.partId));
}

/** 일정 화면에서 보는 나의 상태 */
export interface MyEventState {
  isTarget: boolean;
  myVote: VoteResponse | null;
  myAttendance: AttendanceStatus | null;
}

/** 일정 목록 한 줄 */
export interface EventListItem extends MyEventState {
  id: string;
  title: string;
  type: EventType;
  startsAt: string;
  endsAt: string;
  venue: { id: string; name: string };
  /** 1부·2부로 나눈 연습 */
  split: boolean;
}

export interface EventListPage {
  items: EventListItem[];
  nextCursor: string | null;
}

/** 일정 상세. 수정 화면도 같은 응답을 쓴다. */
export interface EventDetailDto extends EventDto, MyEventState {
  venue: { id: string; name: string; address: string; lat: number; lng: number; radiusM: number; isOneOff: boolean };
  /** 수정, 삭제할 수 있는지 */
  canManage: boolean;
  /** 출석 현황을 볼 수 있다. 입장을 받지 않는 일정은 false */
  canViewAttendance: boolean;
  /** 미투표자에게 알림을 보낼 수 있으면 마지막으로 보낸 결과, 보낼 수 없는 사람에게는 null */
  voteNudge: { last: VoteNudgeResult | null } | null;
  /** 뒤풀이가 없으면 null */
  afterPartyStatus: AfterPartyStatus | null;
  /** 1부·2부의 참석 대상을 부르는 이름(예: '현악기', '전체'). 나누지 않았으면 null */
  segmentLabels: { first: string; second: string } | null;
  /** 1부·2부로 나눈 연습에서 내가 대상일 때의 출석 기준. 그 밖에는 null */
  mine: { partName: string; window: { startsAt: string; endsAt: string } | null } | null;
  /** 대상 단원의 응답 수 */
  votes: { attend: number; absent: number; undecided: number; none: number };
  /** 내 입장, 퇴장 시각. 출석 기록이 없으면 null */
  myRecord: { checkInAt: string | null; checkOutAt: string | null } | null;
  /** 내 임시 출석이 승인 대기일 때, 알림을 받을 파트장이 있는지. 대기가 아니면 null */
  myRequest: { hasLeader: boolean } | null;
  /** 이 일정에 적용되는 지각, 조퇴 기준(분) */
  rules: { lateAfterMin: number; earlyLeaveBeforeMin: number };
}

/** 파트 목록을 짧게 부른다. 기본 묶음이 통째로 들어 있으면 묶음 이름을 쓴다. */
export function partsLabel(
  options: Pick<EventFormOptions, 'groups'> & { parts: { id: string; name: string }[] },
  partIds: string[],
): string {
  const rest = new Set(partIds);
  const names: string[] = [];
  for (const group of options.groups.filter((g) => g.kind === 'DEFAULT')) {
    if (group.partIds.length && group.partIds.every((id) => rest.has(id))) {
      names.push(group.name);
      group.partIds.forEach((id) => rest.delete(id));
    }
  }
  return [...names, ...options.parts.filter((p) => rest.has(p.id)).map((p) => p.name)].join(', ');
}

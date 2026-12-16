import { z } from 'zod';

/** 분 입력의 범위 (지각 기준, 조퇴 기준) */
export const POLICY_MINUTES_MAX = 180;
/** 점수 입력의 범위. 소수점 1자리까지 (Decimal(3,1)) */
export const POLICY_SCORE_MAX = 9.9;
/** 정단원 전환 기준 횟수의 상한. 실수로 큰 값을 넣는 것을 막는다. */
export const POLICY_PROMOTION_MAX = 99;

const minutesSchema = (label: string) =>
  z
    .number({ error: `${label}을 숫자로 입력해 주세요` })
    .int({ error: `${label}은 정수로 입력해 주세요` })
    .min(0, { error: `${label}은 0분 이상이에요` })
    .max(POLICY_MINUTES_MAX, { error: `${label}은 ${POLICY_MINUTES_MAX}분까지 입력할 수 있어요` });

/** 소수점 둘째 자리 이하가 있으면 거절한다. 0.1 + 0.2처럼 부동소수점 오차가 있는 값은 허용 오차로 거른다. */
const hasAtMostOneDecimal = (value: number) => Math.abs(value * 10 - Math.round(value * 10)) < 1e-9;

const scoreSchema = (label: string) =>
  z
    .number({ error: `${label} 점수를 숫자로 입력해 주세요` })
    .min(0, { error: `${label} 점수는 0.0점 이상이에요` })
    .max(POLICY_SCORE_MAX, { error: `${label} 점수는 ${POLICY_SCORE_MAX}점까지 입력할 수 있어요` })
    .refine(hasAtMostOneDecimal, { error: '점수는 소수점 첫째 자리까지 입력할 수 있어요 (예: 0.5)' });

/** 출석 규칙 저장 (ST-06). 저장하면 이후에 만드는 일정부터 이 규칙이 적용된다. */
export const attendancePolicySchema = z.object({
  /** 시작 시각 + N분이 지난 뒤 입장하면 지각 */
  lateAfterMin: minutesSchema('지각 기준'),
  /** 종료 N분 전보다 일찍 퇴장하면 조퇴 */
  earlyLeaveBeforeMin: minutesSchema('조퇴 기준'),
  /** 신입이 정단원 전환 제안을 받는 연습 출석 횟수 */
  promotionAttendCount: z
    .number({ error: '전환 기준 횟수를 숫자로 입력해 주세요' })
    .int({ error: '전환 기준 횟수는 정수로 입력해 주세요' })
    .min(1, { error: '전환 기준 횟수는 1회 이상이에요' })
    .max(POLICY_PROMOTION_MAX, { error: `전환 기준 횟수는 ${POLICY_PROMOTION_MAX}회까지 입력할 수 있어요` }),
  scorePresent: scoreSchema('출석'),
  scoreLate: scoreSchema('지각'),
  scoreEarlyLeave: scoreSchema('조퇴'),
  scoreLateAndEarly: scoreSchema('지각 + 조퇴'),
});
export type AttendancePolicyInput = z.infer<typeof attendancePolicySchema>;

/** 현재 적용 중인 출석 규칙 */
export interface AttendancePolicyDto extends AttendancePolicyInput {
  id: string;
  /** 이 규칙이 적용되기 시작한 시각(ISO) */
  effectiveFrom: string;
}

/** 적용 예시에 쓰는 모임 시간: 19:00 ~ 21:00 */
const START = 19 * 60
const END = 21 * 60

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

export interface ExampleInput {
  lateAfterMin: string
  earlyLeaveBeforeMin: string
  scorePresent: string
  scoreLate: string
  scoreEarlyLeave: string
  scoreLateAndEarly: string
}

export interface ExampleRow {
  name: string
  rule: string
  score: string
}

const isMinutes = (value: string) => /^\d{1,3}$/.test(value) && Number(value) <= 180
const scoreText = (value: string) => (/^\d(\.\d)?$/.test(value) ? `${Number(value).toFixed(1)}점` : '-')

/**
 * 입력한 값으로 계산한 적용 예시. 판정은 서버와 같다.
 * 지각은 시작 + 지각 기준을 넘긴 입장, 조퇴는 종료 - 조퇴 기준보다 이른 퇴장이다.
 * 분 입력이 올바르지 않으면 null을 돌려주고 화면은 예시를 숨긴다.
 */
export function buildExample(input: ExampleInput): ExampleRow[] | null {
  if (!isMinutes(input.lateAfterMin) || !isMinutes(input.earlyLeaveBeforeMin)) return null
  const lateAt = clock(START + Number(input.lateAfterMin))
  const earlyAt = clock(END - Number(input.earlyLeaveBeforeMin))
  return [
    {
      name: '출석',
      rule: `${lateAt}까지 입장, ${earlyAt} 이후 퇴장`,
      score: scoreText(input.scorePresent),
    },
    { name: '지각', rule: `${lateAt} 이후 입장`, score: scoreText(input.scoreLate) },
    { name: '조퇴', rule: `${earlyAt} 이전 퇴장`, score: scoreText(input.scoreEarlyLeave) },
    { name: '지각+조퇴', rule: '둘 다 해당', score: scoreText(input.scoreLateAndEarly) },
  ]
}

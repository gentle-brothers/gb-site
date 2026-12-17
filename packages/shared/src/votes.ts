import { z } from 'zod';
import type { VoteResponse } from './index.js';
import type { PartSection } from './parts.js';

/** 참석 투표 입력. 일정 시작 전까지 바꿀 수 있고, 미투표로 되돌릴 수는 없다. */
export const voteInputSchema = z.object({
  response: z.enum(['ATTEND', 'ABSENT', 'UNDECIDED'], { error: '참석, 불참, 미정 중에서 골라 주세요' }),
});
export type VoteInput = z.infer<typeof voteInputSchema>;

/** 일정의 투표 명단. 대상 단원 전원이 들어가고, 투표하지 않았으면 response가 null이다. */
export interface VoteRoster {
  /** 대상 단원이 속한 악기(파트)를 표시 순서대로 */
  parts: { id: string; name: string; abbreviation: string | null; section: PartSection | null }[];
  members: { id: string; name: string; partId: string | null; response: VoteResponse | null }[];
}

/** 미투표자 알림을 다시 보낼 수 있을 때까지의 시간(분) */
export const VOTE_NUDGE_COOLDOWN_MIN = 60;

/** 직접 보낸 결과. total은 그때의 미투표자, reached는 알림이 간 단원 수 */
export interface VoteNudgeResult {
  sentAt: string;
  total: number;
  reached: number;
}

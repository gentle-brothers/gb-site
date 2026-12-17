/** 정단원 전환 (ST-08, 기획서 4.1.1) */
export interface PromotionItem {
  id: string;
  name: string;
  partName: string | null;
  /** 조건에 세는 연습 출석일(KST, YYYY-MM-DD). legacy는 앱 도입 전 기록 */
  dates: { date: string; legacy: boolean }[];
  /** 보류한 시각 */
  deferredAt: string | null;
}

export interface PromotionListDto {
  /** 전환 기준 횟수 */
  required: number;
  suggested: PromotionItem[];
  deferred: PromotionItem[];
}

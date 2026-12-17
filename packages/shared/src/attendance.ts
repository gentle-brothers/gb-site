import { z } from 'zod';
import type { AttendanceStatus } from './index.js';

/** 입장 버튼은 단원의 기준 시작 몇 분 전부터 열리는지 */
export const CHECK_IN_OPEN_BEFORE_MIN = 30;
/** 퇴장은 일정 종료 몇 분 뒤까지 받는지. 입장은 종료 시각에 마감한다. */
export const CHECK_OUT_CLOSE_AFTER_MIN = 30;

const coordinate = (limit: number) =>
  z
    .number({ error: '위치를 확인할 수 없어요' })
    .min(-limit, { error: '위치를 확인할 수 없어요' })
    .max(limit, { error: '위치를 확인할 수 없어요' });

/** 입장, 퇴장 요청. 좌표는 판정에만 쓰고 저장하지 않는다. */
export const checkLocationSchema = z.object({
  lat: coordinate(90),
  lng: coordinate(180),
  /** 브라우저가 알려 준 오차 반경(m). 지금은 판정에 쓰지 않는다. */
  accuracy: z.number().min(0).optional(),
});
export type CheckLocationInput = z.infer<typeof checkLocationSchema>;

/** 입장, 퇴장 결과 */
export interface AttendanceDto {
  eventId: string;
  checkInAt: string;
  checkOutAt: string | null;
  /** 퇴장 전에는 조퇴로 계산되므로, 모임이 끝나기 전 화면에서는 조퇴로 보여 주지 않는다. */
  status: AttendanceStatus;
  score: number | null;
  /** 이번 요청에서 잰 장소까지의 거리(m) */
  distanceM: number;
}

/** 지구 평균 반지름(m) */
const EARTH_RADIUS_M = 6_371_000;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

export interface Coordinates {
  lat: number;
  lng: number;
}

/**
 * 두 좌표 사이의 거리(m, 하버사인). 반올림하지 않으므로 저장, 표시할 때 반올림한다.
 * 반경 판정은 서버 결과가 최종이고, web에서는 버튼 상태를 보여 줄 때만 쓴다.
 */
export function distanceMeters(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  // 부동소수점 오차로 h가 1을 아주 조금 넘으면 asin이 NaN이 된다.
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

const KST = 9 * 3600_000;
const DAY = 24 * 3600_000;

/** 뒤풀이 당일이 끝나는 시각(한국 시간 자정). 그 전까지 응답을 바꿀 수 있다. */
export const responseDeadline = (startsAt: Date) =>
  new Date(Math.floor((startsAt.getTime() + KST) / DAY) * DAY + DAY - KST);

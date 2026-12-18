import {
  isFutureMonth,
  isRealDate,
  joinedMonthSchema,
  joinedYearSchema,
  legacyDatesSchema,
  todayKst,
  yearScoreSchema,
} from '@gentle-brothers/shared';

describe('날짜', () => {
  it.each([
    ['2024-03-09', true],
    ['2024-02-30', false],
    ['2024-2-3', false],
    ['abc', false],
  ])('isRealDate(%s)', (value, expected) => {
    expect(isRealDate(value)).toBe(expected);
  });

  it('한국 시간 기준 오늘을 구한다', () => {
    expect(todayKst(new Date('2026-12-16T16:00:00Z'))).toBe('2026-12-17');
  });
});

describe('입단년월', () => {
  it('2006년 이전과 13월, 0월은 거절한다', () => {
    expect(joinedYearSchema.safeParse(2006).success).toBe(false);
    expect(joinedYearSchema.safeParse(2007).success).toBe(true);
    expect(joinedMonthSchema.safeParse(13).success).toBe(false);
    expect(joinedMonthSchema.safeParse(0).success).toBe(false);
    expect(joinedMonthSchema.safeParse(12).success).toBe(true);
  });

  it('이번 달까지만 받고 다음 달부터는 미래다', () => {
    const today = todayKst();
    const year = Number(today.slice(0, 4));
    const month = Number(today.slice(5, 7));
    expect(isFutureMonth(year, month)).toBe(false);
    expect(month === 12 ? isFutureMonth(year + 1, 1) : isFutureMonth(year, month + 1)).toBe(true);
  });
});

describe('과거 출석 날짜와 연도별 점수', () => {
  it('2006년 이전, 없는 날짜, 미래 날짜는 거절한다', () => {
    expect(legacyDatesSchema.safeParse(['2006-12-31']).success).toBe(false);
    expect(legacyDatesSchema.safeParse(['2024-02-30']).success).toBe(false);
    expect(legacyDatesSchema.safeParse(['2999-01-01']).success).toBe(false);
  });

  it('출석 날짜는 중복을 합치고 정렬한다', () => {
    expect(legacyDatesSchema.parse(['2024-04-06', '2024-03-09', '2024-03-09'])).toEqual(['2024-03-09', '2024-04-06']);
  });

  it('연도별 점수는 2007년부터 올해까지, 소수 첫째 자리까지다', () => {
    expect(yearScoreSchema.safeParse({ year: 2006, score: 1 }).success).toBe(false);
    expect(yearScoreSchema.safeParse({ year: 2007, score: 1 }).success).toBe(true);
    expect(yearScoreSchema.safeParse({ year: Number(todayKst().slice(0, 4)) + 1, score: 1 }).success).toBe(false);
    expect(yearScoreSchema.safeParse({ year: 2024, score: 17.5 }).success).toBe(true);
    expect(yearScoreSchema.safeParse({ year: 2024, score: 17.55 }).success).toBe(false);
    expect(yearScoreSchema.safeParse({ year: 2024, score: -1 }).success).toBe(false);
  });
});

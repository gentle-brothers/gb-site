import {
  bulkTemplateCsv,
  formatJoinedAt,
  parseJoinedAt,
  isRealDate,
  parseDelimited,
  registerMemberSchema,
  rowsFromCells,
  toCsv,
  todayKst,
} from '@gentle-brothers/shared';

const PART = '0198f3a2-7b1c-7000-8000-000000000001';
const valid = { name: '홍길동', partId: PART, joinedYear: 2023, joinedMonth: 3 };

describe('parseDelimited', () => {
  it('구글 시트에서 복사한 탭 구분 글을 읽는다', () => {
    const cells = parseDelimited('이름\t파트\n홍길동\t첼로\n김서연\t플루트');
    expect(cells).toEqual([['이름', '파트'], ['홍길동', '첼로'], ['김서연', '플루트']]);
  });

  it('CSV의 따옴표, 쉼표가 든 칸, 윈도 줄바꿈, BOM을 처리한다', () => {
    const cells = parseDelimited('﻿이름,출석일\r\n홍길동,"2024-03-09, 2024-03-16"\r\n"김""서연",\r\n');
    expect(cells).toEqual([['이름', '출석일'], ['홍길동', '2024-03-09, 2024-03-16'], ['김"서연', '']]);
  });

  it('빈 줄은 건너뛰고 칸 앞뒤 공백을 지운다', () => {
    expect(parseDelimited('a , b\n\n  \nc,d')).toEqual([['a', 'b'], ['c', 'd']]);
  });

  it('머리글 줄은 건너뛰고 칸이 모자란 행은 빈 값으로 채운다', () => {
    const rows = rowsFromCells(parseDelimited('이름,파트,입단년도\n홍길동,첼로,2023'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: '홍길동', part: '첼로', joinedAt: '2023', phone: '', attendanceDates: '' });
  });

  it('머리글이 없어도 읽는다', () => {
    expect(rowsFromCells(parseDelimited('홍길동,첼로,2023'))).toHaveLength(1);
  });

  it('양식 CSV를 다시 읽으면 예시 두 행이 나온다', () => {
    const rows = rowsFromCells(parseDelimited(bulkTemplateCsv()));
    expect(rows.map((r) => r.name)).toEqual(['홍길동', '김서연']);
    expect(rows[0]!.attendanceDates).toBe('2024-03-09, 2024-03-16');
  });
});

describe('toCsv', () => {
  it('쉼표, 따옴표, 줄바꿈이 든 칸을 감싼다', () => {
    expect(toCsv([['a,b', 'c"d', 'e\nf']])).toBe('"a,b","c""d","e\nf"');
  });

  it('엑셀이 수식으로 읽지 않도록 =, +, -, @로 시작하는 칸 앞에 작은따옴표를 붙인다', () => {
    expect(toCsv([['=1+1', '+SUM(A1)', '-1', '@x', '정상']])).toBe("'=1+1,'+SUM(A1),'-1,'@x,정상");
  });
});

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

describe('registerMemberSchema', () => {
  it('필수 값만으로 등록할 수 있고 신분은 정단원, 직책은 단원이 기본이다', () => {
    const parsed = registerMemberSchema.parse(valid);
    expect(parsed).toMatchObject({ memberType: 'REGULAR', position: 'TUTTI', attendanceDates: [], yearScores: [], allowDuplicate: false });
  });

  it('이름, 파트, 입단년월은 필수다', () => {
    expect(registerMemberSchema.safeParse({ ...valid, name: ' ' }).success).toBe(false);
    expect(registerMemberSchema.safeParse({ ...valid, partId: 'x' }).success).toBe(false);
    expect(registerMemberSchema.safeParse({ ...valid, joinedYear: undefined }).success).toBe(false);
    expect(registerMemberSchema.safeParse({ ...valid, joinedMonth: undefined }).success).toBe(false);
  });

  it('2006년 이전, 13월, 이번 달 이후의 입단년월은 거절한다', () => {
    expect(registerMemberSchema.safeParse({ ...valid, joinedYear: 2006 }).success).toBe(false);
    expect(registerMemberSchema.safeParse({ ...valid, joinedMonth: 13 }).success).toBe(false);
    expect(registerMemberSchema.safeParse({ ...valid, joinedMonth: 0 }).success).toBe(false);
    const today = todayKst();
    const year = Number(today.slice(0, 4));
    const month = Number(today.slice(5, 7));
    expect(registerMemberSchema.safeParse({ ...valid, joinedYear: year, joinedMonth: month }).success).toBe(true);
    const next = month === 12 ? { joinedYear: year + 1, joinedMonth: 1 } : { joinedYear: year, joinedMonth: month + 1 };
    expect(registerMemberSchema.safeParse({ ...valid, ...next }).success).toBe(false);
  });

  it('2006년 이전 출석 날짜와 연도별 점수, 올해 이후 연도는 거절한다', () => {
    expect(registerMemberSchema.safeParse({ ...valid, attendanceDates: ['2006-12-31'] }).success).toBe(false);
    expect(registerMemberSchema.safeParse({ ...valid, yearScores: [{ year: 2006, score: 1 }] }).success).toBe(false);
    expect(registerMemberSchema.safeParse({ ...valid, yearScores: [{ year: 2007, score: 1 }] }).success).toBe(true);
    expect(
      registerMemberSchema.safeParse({ ...valid, yearScores: [{ year: Number(todayKst().slice(0, 4)) + 1, score: 1 }] }).success,
    ).toBe(false);
  });

  it('출석 날짜는 중복을 합치고 정렬하며, 없는 날짜와 미래 날짜는 거절한다', () => {
    const ok = registerMemberSchema.parse({ ...valid, attendanceDates: ['2024-04-06', '2024-03-09', '2024-03-09'] });
    expect(ok.attendanceDates).toEqual(['2024-03-09', '2024-04-06']);
    expect(registerMemberSchema.safeParse({ ...valid, attendanceDates: ['2024-02-30'] }).success).toBe(false);
    expect(registerMemberSchema.safeParse({ ...valid, attendanceDates: ['2999-01-01'] }).success).toBe(false);
  });

  it('연도별 점수는 소수 첫째 자리까지, 같은 연도는 한 번만', () => {
    expect(registerMemberSchema.safeParse({ ...valid, yearScores: [{ year: 2024, score: 17.5 }] }).success).toBe(true);
    expect(registerMemberSchema.safeParse({ ...valid, yearScores: [{ year: 2024, score: 17.55 }] }).success).toBe(false);
    expect(registerMemberSchema.safeParse({ ...valid, yearScores: [{ year: 2024, score: -1 }] }).success).toBe(false);
    expect(
      registerMemberSchema.safeParse({ ...valid, yearScores: [{ year: 2024, score: 1 }, { year: 2024, score: 2 }] }).success,
    ).toBe(false);
  });

  it('전화번호는 선택이고 하이픈을 지운다', () => {
    expect(registerMemberSchema.parse({ ...valid, phone: '010-1234-5678' }).phone).toBe('01012345678');
    expect(registerMemberSchema.parse({ ...valid, phone: '' }).phone).toBeUndefined();
    expect(registerMemberSchema.safeParse({ ...valid, phone: '12ab' }).success).toBe(false);
  });
});

describe('입단년월 글자', () => {
  it.each([
    ['2023-03', 2023, 3],
    ['2023.3', 2023, 3],
    ['2023/03', 2023, 3],
    ['2023년 3월', 2023, 3],
    ['202303', 2023, 3],
    [' 2023-12 ', 2023, 12],
  ])('parseJoinedAt(%s)', (text, year, month) => {
    expect(parseJoinedAt(text)).toEqual({ year, month });
  });

  it.each(['2023', '23-03', '2023-', '3월', 'abc', ''])('읽지 못하는 글자 %j', (text) => {
    expect(parseJoinedAt(text)).toBeNull();
  });

  it('표시 글자는 월을 두 자리로 맞춘다', () => {
    expect(formatJoinedAt(2023, 3)).toBe('2023.03');
    expect(formatJoinedAt(2023, null)).toBe('2023');
    expect(formatJoinedAt(null, null)).toBe('');
  });
});

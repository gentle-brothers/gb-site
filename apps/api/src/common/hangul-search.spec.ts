import { matchesKoreanName } from '@gentle-brothers/shared';

describe('matchesKoreanName', () => {
  it.each([
    ['홍길동', '홍길', true],
    ['홍길동', '길동', true],
    ['홍길동', '홍길동', true],
    ['홍길동', '김', false],
    ['홍길동', '홍길동이', false],
  ])('일반 검색: %s / %s', (name, q, expected) => {
    expect(matchesKoreanName(name, q)).toBe(expected);
  });

  it.each([
    ['홍길동', 'ㅎㄱㄷ', true],
    ['홍길동', 'ㄱㄷ', true],
    ['홍길동', 'ㅎ', true],
    ['홍길동', 'ㄱㄱ', false],
    ['김서연', 'ㄱㅅㅇ', true],
    ['박민수', 'ㅂㅁㅅ', true],
    ['박민수', 'ㅁㅅㅂ', false],
  ])('초성 검색: %s / %s', (name, q, expected) => {
    expect(matchesKoreanName(name, q)).toBe(expected);
  });

  it.each([
    ['홍길동', '홍ㄱ', true],
    ['홍길동', 'ㅎ길', true],
    ['홍길동', '홍ㄱㄷ', true],
    ['홍길동', '홍ㄷ', false],
  ])('완성된 글자와 초성을 섞어서: %s / %s', (name, q, expected) => {
    expect(matchesKoreanName(name, q)).toBe(expected);
  });

  it('입력 중인 마지막 글자(받침 없음, 겹받침 직전)도 맞는다', () => {
    expect(matchesKoreanName('홍길동', '홍기')).toBe(true); // 길을 치는 중
    expect(matchesKoreanName('홍길동', '호')).toBe(true); // 홍을 치는 중
    expect(matchesKoreanName('김서연', '김서여')).toBe(true);
    expect(matchesKoreanName('홍길동', '홍그')).toBe(false);
  });

  it('입력 중이 아닌 가운데 글자는 정확히 같아야 한다', () => {
    expect(matchesKoreanName('홍길동', '호길')).toBe(false);
  });

  it('영문은 대소문자를 가리지 않고, 빈 검색어는 모두 맞는다', () => {
    expect(matchesKoreanName('Alex Kim', 'alex')).toBe(true);
    expect(matchesKoreanName('홍길동', '')).toBe(true);
    expect(matchesKoreanName('홍길동', '   ')).toBe(true);
  });
});

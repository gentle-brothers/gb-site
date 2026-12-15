import { canBeChoseong, disassemble, getChoseong } from 'es-hangul';

/** 이름의 글자 하나가 검색어의 글자 하나와 맞는지. 검색어의 마지막 글자는 입력 중일 수 있어 받침이 덜 들어와도 맞는 것으로 본다. */
function charMatches(nameChar: string, queryChar: string, isLast: boolean): boolean {
  if (nameChar === queryChar) return true;
  // 초성 하나만 입력한 글자(ㅎ): 이름 글자의 초성이 같으면 맞다.
  if (canBeChoseong(queryChar)) return getChoseong(nameChar) === queryChar;
  // 입력 중인 마지막 글자(예: 길동을 치는 중에 '기'): 자모를 풀어서 앞부분이 같으면 맞다.
  return isLast && disassemble(nameChar).startsWith(disassemble(queryChar));
}

/**
 * 한글 이름 검색. 일반 검색에 더해 초성 검색을 지원한다.
 * - `홍길` → 홍길동 (일부 일치)
 * - `ㅎㄱㄷ` → 홍길동 (초성만)
 * - `홍ㄱ` → 홍길동 (완성된 글자와 초성을 섞어서)
 * - `홍기` → 홍길동 (아직 받침을 못 친 마지막 글자)
 * 영문은 대소문자를 가리지 않는다. 빈 검색어는 모든 이름에 맞는다.
 */
export function matchesKoreanName(name: string, query: string): boolean {
  const q = [...query.trim().toLowerCase()];
  if (q.length === 0) return true;
  const n = [...name.toLowerCase()];
  for (let start = 0; start + q.length <= n.length; start++) {
    if (q.every((c, i) => charMatches(n[start + i]!, c, i === q.length - 1))) return true;
  }
  return false;
}

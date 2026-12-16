import { buildExample } from '@gentle-brothers/shared'

const base = {
  lateAfterMin: '10',
  earlyLeaveBeforeMin: '10',
  scorePresent: '1.0',
  scoreLate: '0.5',
  scoreEarlyLeave: '0.5',
  scoreLateAndEarly: '0.5',
}

describe('buildExample', () => {
  it('19:00~21:00 모임을 기본 규칙으로 계산한다', () => {
    const rows = buildExample(base)!
    expect(rows[0]).toEqual({ name: '출석', rule: '19:10까지 입장, 20:50 이후 퇴장', score: '1.0점' })
    expect(rows[1]?.rule).toBe('19:10 이후 입장')
    expect(rows[2]?.rule).toBe('20:50 이전 퇴장')
  })

  it('지각 기준을 15분으로 바꾸면 19:15로 바뀐다', () => {
    expect(buildExample({ ...base, lateAfterMin: '15' })![1]?.rule).toBe('19:15 이후 입장')
  })

  it('점수는 소수점 1자리로 보이고 비어 있으면 -', () => {
    const rows = buildExample({ ...base, scoreLate: '1', scoreEarlyLeave: '' })!
    expect(rows[1]?.score).toBe('1.0점')
    expect(rows[2]?.score).toBe('-')
  })

  it('분이 비었거나 범위를 벗어나면 예시를 숨긴다', () => {
    expect(buildExample({ ...base, lateAfterMin: '' })).toBeNull()
    expect(buildExample({ ...base, earlyLeaveBeforeMin: '181' })).toBeNull()
  })
})

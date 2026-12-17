import { distanceMeters, memberWindow } from '@gentle-brothers/shared';
import { describe, expect, it } from 'vitest';
import { Prisma } from '../generated/prisma/client.js';
import { calculateAttendance, type ScoringPolicy } from './calculate-attendance.js';

const score = (value: string) => new Prisma.Decimal(value);
const policy: ScoringPolicy = {
  lateAfterMin: 10,
  earlyLeaveBeforeMin: 10,
  scorePresent: score('1.0'),
  scoreLate: score('0.5'),
  scoreEarlyLeave: score('0.5'),
  scoreLateAndEarly: score('0.5'),
};
// 19:00 ~ 21:00 (Asia/Seoul)
const window = { startsAt: '2026-12-22T10:00:00.000Z', endsAt: '2026-12-22T12:00:00.000Z' };
const at = (clock: string) => new Date(`2026-12-22T${clock}+09:00`);

const judge = (checkIn: string, checkOut: string | null, rules: ScoringPolicy = policy) => {
  const result = calculateAttendance(window, rules, at(checkIn), checkOut ? at(checkOut) : null);
  return [result.status, result.score.toFixed(1)];
};

describe('calculateAttendance', () => {
  it('시작 + 지각 기준 정각까지는 출석, 그 뒤는 지각이다', () => {
    expect(judge('19:10:00', '21:00:00')).toEqual(['PRESENT', '1.0']);
    expect(judge('19:10:00.001', '21:00:00')).toEqual(['LATE', '0.5']);
    expect(judge('19:10:01', '21:00:00')).toEqual(['LATE', '0.5']);
  });

  it('시작 전에 입장해도 출석이다', () => {
    expect(judge('18:30:00', '21:00:00')).toEqual(['PRESENT', '1.0']);
  });

  it('종료 - 조퇴 기준 정각부터는 출석, 그 전은 조퇴다', () => {
    expect(judge('19:00:00', '20:50:00')).toEqual(['PRESENT', '1.0']);
    expect(judge('19:00:00', '20:49:59')).toEqual(['EARLY_LEAVE', '0.5']);
  });

  it('퇴장 기록이 없으면 조퇴다', () => {
    expect(judge('19:00:00', null)).toEqual(['EARLY_LEAVE', '0.5']);
  });

  it('지각하고 일찍 나가면 지각 + 조퇴다', () => {
    expect(judge('19:30:00', '20:00:00')).toEqual(['LATE_AND_EARLY_LEAVE', '0.5']);
    expect(judge('19:30:00', null)).toEqual(['LATE_AND_EARLY_LEAVE', '0.5']);
  });

  it('규칙의 기준 분과 점수를 바꾸면 결과도 바뀐다', () => {
    const rules: ScoringPolicy = {
      lateAfterMin: 0,
      earlyLeaveBeforeMin: 0,
      scorePresent: score('2.0'),
      scoreLate: score('0.7'),
      scoreEarlyLeave: score('0.3'),
      scoreLateAndEarly: score('0.1'),
    };
    expect(judge('19:00:00', '21:00:00', rules)).toEqual(['PRESENT', '2.0']);
    expect(judge('19:00:01', '21:00:00', rules)).toEqual(['LATE', '0.7']);
    expect(judge('19:00:00', '20:59:59', rules)).toEqual(['EARLY_LEAVE', '0.3']);
    expect(judge('19:00:01', '20:59:59', rules)).toEqual(['LATE_AND_EARLY_LEAVE', '0.1']);
  });

  it('1부·2부로 나눈 연습은 단원의 기준 시각으로 판정한다', () => {
    // 2부는 20:00 시작, 1부는 현악기만
    const event = {
      ...window,
      split: { secondStartsAt: '2026-12-22T11:00:00.000Z', first: { partIds: ['strings'] }, second: { partIds: [] } },
    };
    const winds = memberWindow(event, 'winds')!;
    const result = calculateAttendance(winds, policy, at('20:10:00'), at('20:50:00'));
    expect(result.status).toBe('PRESENT');
  });
});

describe('distanceMeters', () => {
  const cityHall = { lat: 37.5665, lng: 126.978 };

  it('같은 좌표는 0m다', () => {
    expect(distanceMeters(cityHall, cityHall)).toBe(0);
  });

  it('위도 0.001도는 약 111m다', () => {
    expect(distanceMeters(cityHall, { ...cityHall, lat: cityHall.lat + 0.001 })).toBeCloseTo(111.19, 1);
  });

  it('경도 차이는 위도에 따라 줄어든다', () => {
    expect(distanceMeters(cityHall, { ...cityHall, lng: cityHall.lng + 0.001 })).toBeCloseTo(88.14, 1);
  });

  it('서울시청에서 부산시청까지는 약 325km다', () => {
    const km = distanceMeters(cityHall, { lat: 35.1798, lng: 129.075 }) / 1000;
    expect(km).toBeGreaterThan(320);
    expect(km).toBeLessThan(330);
  });
});

import { assertPartAccess, canAccessPart } from './part-access.js';

const base = { role: 'MEMBER', status: 'ACTIVE', partId: 'p1', isPartLeader: true } as const;

describe('part-access', () => {
  it('파트장은 자기 파트만, 운영진 이상은 모든 파트', () => {
    expect(canAccessPart(base, 'p1')).toBe(true);
    expect(canAccessPart(base, 'p2')).toBe(false);
    expect(canAccessPart({ ...base, role: 'STAFF', isPartLeader: false }, 'p2')).toBe(true);
    expect(canAccessPart({ ...base, role: 'ADMIN', isPartLeader: false }, 'p2')).toBe(true);
  });

  it('파트장이 아니거나 휴단이거나 파트가 없거나 대상 파트를 모르면 거절', () => {
    expect(canAccessPart({ ...base, isPartLeader: false }, 'p1')).toBe(false);
    expect(canAccessPart({ ...base, status: 'ON_LEAVE' }, 'p1')).toBe(false);
    expect(canAccessPart({ ...base, partId: null }, null)).toBe(false);
    expect(canAccessPart(base, undefined)).toBe(false);
  });

  it('assertPartAccess는 거절 시 403 PART_SCOPE_FORBIDDEN', () => {
    expect(() => assertPartAccess(base, 'p2')).toThrow(
      expect.objectContaining({ status: 403, response: expect.objectContaining({ code: 'PART_SCOPE_FORBIDDEN' }) }),
    );
    expect(() => assertPartAccess(base, 'p1')).not.toThrow();
  });
});

import type { AuthUser } from '../common/current-user.decorator.js';
import { canDelete, canEdit, canSee, canTarget, canWrite, isPostTarget, visibleWhere } from './post-access.js';

const user = (over: Partial<AuthUser> = {}): AuthUser => ({
  id: 'm1', role: 'MEMBER', status: 'ACTIVE', memberType: 'REGULAR', partId: 'flute',
  isPartLeader: false, position: 'TUTTI', ...over,
});
const staff = user({ id: 's1', role: 'STAFF' });
const post = (over: object = {}) => ({ authorId: 'x', targetScope: 'ALL' as const, partIds: [] as string[], ...over });

describe('글 권한', () => {
  it('공지는 운영진과 관리자만, 소식은 활동 중인 단원이 쓴다', () => {
    expect(canWrite(staff, 'NOTICE')).toBe(true);
    expect(canWrite(user({ role: 'ADMIN' }), 'NOTICE')).toBe(true);
    expect(canWrite(user(), 'NOTICE')).toBe(false);
    expect(canWrite(user({ isPartLeader: true }), 'NOTICE')).toBe(false);
    expect(canWrite(user(), 'NEWS')).toBe(true);
    expect(canWrite(user({ memberType: 'NEW' }), 'NEWS')).toBe(true);
    expect(canWrite(user({ status: 'ON_LEAVE' }), 'NEWS')).toBe(false);
  });

  it('단원의 소식 대상은 전체이거나 자기 파트 하나뿐, 운영진은 어느 파트든', () => {
    expect(canTarget(user(), { targetScope: 'ALL', partIds: [] })).toBe(true);
    expect(canTarget(user(), { targetScope: 'PARTS', partIds: ['flute'] })).toBe(true);
    expect(canTarget(user(), { targetScope: 'PARTS', partIds: ['cello'] })).toBe(false);
    expect(canTarget(user(), { targetScope: 'PARTS', partIds: ['flute', 'cello'] })).toBe(false);
    expect(canTarget(user({ partId: null }), { targetScope: 'PARTS', partIds: ['flute'] })).toBe(false);
    expect(canTarget(staff, { targetScope: 'PARTS', partIds: ['cello', 'oboe'] })).toBe(true);
  });

  it('전체 글은 모두, 파트 글은 그 파트와 쓴 사람과 운영진이 본다', () => {
    expect(canSee(user(), post())).toBe(true);
    expect(canSee(user(), post({ targetScope: 'PARTS', partIds: ['flute', 'oboe'] }))).toBe(true);
    expect(canSee(user(), post({ targetScope: 'PARTS', partIds: ['cello'] }))).toBe(false);
    expect(canSee(user({ partId: null }), post({ targetScope: 'PARTS', partIds: ['cello'] }))).toBe(false);
    expect(canSee(user(), post({ authorId: 'm1', targetScope: 'PARTS', partIds: ['cello'] }))).toBe(true);
    expect(canSee(staff, post({ targetScope: 'PARTS', partIds: ['cello'] }))).toBe(true);
  });

  it('목록 조회 조건도 같은 규칙이다', () => {
    expect(visibleWhere(staff)).toEqual({});
    expect(visibleWhere(user()).OR).toEqual([
      { authorId: 'm1' },
      { targetScope: 'ALL' },
      { targetParts: { some: { partId: 'flute' } } },
    ]);
    // 파트가 없으면 파트 조건을 넣지 않는다.
    expect(visibleWhere(user({ partId: null })).OR).toHaveLength(2);
  });

  it('읽음 대상: 전체 글은 모두, 파트 글은 그 파트', () => {
    expect(isPostTarget(user(), { targetScope: 'ALL', partIds: [] })).toBe(true);
    expect(isPostTarget(user(), { targetScope: 'PARTS', partIds: ['cello'] })).toBe(false);
    expect(isPostTarget(user(), { targetScope: 'PARTS', partIds: ['flute'] })).toBe(true);
  });

  it('고치는 것은 작성자만, 지우는 것은 작성자와 운영진', () => {
    expect(canEdit(user(), { authorId: 'm1' })).toBe(true);
    expect(canEdit(staff, { authorId: 'm1' })).toBe(false);
    expect(canDelete(user(), { authorId: 'm1' })).toBe(true);
    expect(canDelete(user(), { authorId: 'x' })).toBe(false);
    expect(canDelete(staff, { authorId: 'x' })).toBe(true);
  });
});

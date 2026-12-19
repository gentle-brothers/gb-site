import type { AuthUser } from '../common/current-user.decorator.js';
import { PostsService } from './posts.service.js';

const user = (over: Partial<AuthUser> = {}): AuthUser => ({
  id: 'm1', role: 'MEMBER', status: 'ACTIVE', memberType: 'REGULAR', partId: 'flute',
  isPartLeader: false, position: 'TUTTI', ...over,
});
const staff = user({ id: 's1', role: 'STAFF' });

const row = (over: object = {}) => ({
  id: 'p1', kind: 'NOTICE', title: '제목', body: '본문', targetScope: 'ALL', authorId: 's1',
  createdAt: new Date('2026-12-19T01:00:00Z'), editedAt: null,
  author: { id: 's1', name: '운영', part: { name: '첼로' } },
  targetParts: [] as { part: { id: string; name: string; sortOrder: number } }[],
  reads: [] as { memberId: string }[],
  ...over,
});

describe('공지와 소식', () => {
  const post = { findFirst: vi.fn(), count: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() };
  const part = { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn() };
  const postRead = { createMany: vi.fn() };
  const postReaction = { findMany: vi.fn(), createMany: vi.fn(), deleteMany: vi.fn() };
  const member = { findMany: vi.fn() };
  const groupOptions = vi.fn();
  const notified = vi.fn();
  const service = new PostsService({ post, part, postRead, member, postReaction } as never, { options: groupOptions } as never, { created: notified } as never, { urlOf: (key: string | null) => (key ? `https://cdn/${key}` : null) } as never);

  beforeEach(() => {
    vi.resetAllMocks();
    postReaction.findMany.mockResolvedValue([]);
    // 고른 파트가 모두 공개 파트인 것으로 둔다.
    part.count.mockImplementation(({ where }: { where: { id: { in: string[] } } }) => Promise.resolve(where.id.in.length));
  });

  describe('목록', () => {
    it('최신순(id 내림차순)으로 한 건 더 읽어 다음 쪽이 있는지 안다', async () => {
      post.findMany.mockResolvedValue([row({ id: 'p3' }), row({ id: 'p2' }), row({ id: 'p1' })]);
      const page = await service.list(user(), { limit: 2 });
      expect(page.items.map((i) => i.id)).toEqual(['p3', 'p2']);
      expect(page.nextCursor).toBe('p2');
      const query = post.findMany.mock.calls[0]![0];
      expect(query.orderBy).toEqual({ id: 'desc' });
      expect(query.take).toBe(3);
    });

    it('커서를 주면 그 글 다음부터 읽고, 종류로 거른다', async () => {
      post.findMany.mockResolvedValue([]);
      const page = await service.list(user(), { limit: 20, cursor: 'p2', kind: 'NEWS' });
      expect(page.nextCursor).toBeNull();
      const query = post.findMany.mock.calls[0]![0];
      expect(query.cursor).toEqual({ id: 'p2' });
      expect(query.skip).toBe(1);
      expect(query.where.AND).toContainEqual({ kind: 'NEWS' });
    });

    it('보이는 범위를 조회 조건에 넣는다(운영진은 제한 없음)', async () => {
      post.findMany.mockResolvedValue([]);
      await service.list(user(), { limit: 20 });
      expect(post.findMany.mock.calls[0]![0].where.AND[0].OR).toContainEqual({ targetParts: { some: { partId: 'flute' } } });
      await service.list(staff, { limit: 20 });
      expect(post.findMany.mock.calls[1]![0].where.AND[0]).toEqual({});
    });

    it('안 읽음은 내가 대상인 남의 공지 중 읽지 않은 것만', async () => {
      post.findMany.mockResolvedValue([
        row({ id: 'a' }),
        row({ id: 'b', reads: [{ memberId: 'm1' }] }),
        row({ id: 'c', kind: 'NEWS' }),
        row({ id: 'd', authorId: 'm1' }),
        row({ id: 'e', targetScope: 'PARTS', targetParts: [{ part: { id: 'cello', name: '첼로', sortOrder: 4 } }] }),
      ]);
      const page = await service.list(user(), { limit: 20 });
      expect(Object.fromEntries(page.items.map((i) => [i.id, i.unread]))).toEqual({
        a: true, b: false, c: false, d: false, e: false,
      });
    });

    it('본문은 앞부분만 미리보기로 주고, 대상 파트는 파트 순서대로 준다', async () => {
      post.findMany.mockResolvedValue([
        row({
          body: 'ㄱ'.repeat(300),
          targetScope: 'PARTS',
          targetParts: [
            { part: { id: 'b', name: '비올라', sortOrder: 3 } },
            { part: { id: 'a', name: '바이올린', sortOrder: 1 } },
          ],
        }),
      ]);
      const [item] = (await service.list(staff, { limit: 20 })).items;
      expect(item!.preview).toHaveLength(100);
      expect(item!.targetParts.map((p) => p.name)).toEqual(['바이올린', '비올라']);
      expect(item).not.toHaveProperty('body');
    });
  });

  describe('상세', () => {
    it('대상이 아닌 파트 글은 404, 있는지도 알려 주지 않는다', async () => {
      post.findUnique.mockResolvedValue(
        row({ targetScope: 'PARTS', targetParts: [{ part: { id: 'cello', name: '첼로', sortOrder: 4 } }] }),
      );
      await expect(service.detail(user(), 'p1')).rejects.toMatchObject({ status: 404 });
      await expect(service.detail(staff, 'p1')).resolves.toMatchObject({ id: 'p1' });
    });

    it('없는 글은 404', async () => {
      post.findUnique.mockResolvedValue(null);
      await expect(service.detail(user(), 'x')).rejects.toMatchObject({ status: 404 });
    });

    it('본문과 고치기, 지우기 가능 여부를 준다', async () => {
      post.findUnique.mockResolvedValue(row({ authorId: 'm1', kind: 'NEWS' }));
      await expect(service.detail(user(), 'p1')).resolves.toMatchObject({ body: '본문', canEdit: true, canDelete: true });
      post.findUnique.mockResolvedValue(row());
      await expect(service.detail(staff, 'p1')).resolves.toMatchObject({ canEdit: true, canDelete: true });
      await expect(service.detail(user(), 'p1')).resolves.toMatchObject({ canEdit: false, canDelete: false });
    });
  });

  describe('쓰기', () => {
    const input = (over: object = {}) => ({
      kind: 'NEWS' as const, title: '', body: '내용', targetScope: 'ALL' as const, partIds: [] as string[], ...over,
    });
    beforeEach(() => {
      post.create.mockResolvedValue({ id: 'p1' });
      post.findUnique.mockResolvedValue(row({ kind: 'NEWS', authorId: 'm1' }));
    });

    it('본문 HTML에서 스크립트와 허용하지 않은 스타일을 지우고 글자 수는 태그를 빼고 센다', async () => {
      await service.create(user(), input({ body: '<p style="color:#ff0000;position:fixed">안녕</p><script>alert(1)</script>' }));
      expect(post.create.mock.calls[0]![0].data.body).toBe('<p style="color:#ff0000">안녕</p>');
      await expect(service.create(user(), input({ body: '<p>' + 'ㄱ'.repeat(3001) + '</p>' }))).rejects.toMatchObject({ status: 400 });
      await expect(service.create(user(), input({ body: '<p> </p>' }))).rejects.toMatchObject({ status: 400 });
    });

    it('공지는 기본으로 알리고, 소식은 알림을 고른 때만 알린다', async () => {
      await service.create(staff, input({ kind: 'NOTICE', title: '공지' }));
      expect(notified).toHaveBeenCalledTimes(1);
      await service.create(staff, input({ kind: 'NOTICE', title: '공지', notify: false }));
      await service.create(user(), input());
      expect(notified).toHaveBeenCalledTimes(1);
      await service.create(user(), input({ notify: true }));
      expect(notified).toHaveBeenCalledTimes(2);
    });

    it('단원이 공지를 쓰면 403 POST_FORBIDDEN', async () => {
      await expect(service.create(user(), input({ kind: 'NOTICE', title: '공지' }))).rejects.toMatchObject({
        status: 403, response: { code: 'POST_FORBIDDEN' },
      });
      expect(post.create).not.toHaveBeenCalled();
    });

    it('운영진은 공지를 쓰고, 작성자와 대상 파트를 저장한다', async () => {
      await service.create(staff, input({ kind: 'NOTICE', title: '공지', targetScope: 'PARTS', partIds: ['cello', 'oboe'] }));
      const data = post.create.mock.calls[0]![0].data;
      expect(data).toMatchObject({ kind: 'NOTICE', title: '공지', authorId: 's1', targetScope: 'PARTS' });
      expect(data.targetParts.create).toEqual([{ partId: 'cello' }, { partId: 'oboe' }]);
    });

    it('소식은 제목이 없으면 null로 저장한다', async () => {
      await service.create(user(), input());
      expect(post.create.mock.calls[0]![0].data).toMatchObject({ title: null, authorId: 'm1' });
    });

    it('신입도 소식을 쓴다', async () => {
      await service.create(user({ memberType: 'NEW' }), input());
      expect(post.create).toHaveBeenCalled();
    });

    it('단원이 다른 파트로 소식을 보내면 403', async () => {
      await expect(service.create(user(), input({ targetScope: 'PARTS', partIds: ['cello'] }))).rejects.toMatchObject({
        response: { code: 'POST_FORBIDDEN' },
      });
      await service.create(user(), input({ targetScope: 'PARTS', partIds: ['flute'] }));
      expect(post.create).toHaveBeenCalledTimes(1);
    });

    it('공개하지 않는 파트를 대상으로 하면 400', async () => {
      part.count.mockResolvedValue(0);
      await expect(service.create(staff, input({ targetScope: 'PARTS', partIds: ['gone'] }))).rejects.toMatchObject({
        status: 400,
      });
      expect(post.create).not.toHaveBeenCalled();
    });

    it('휴단 단원은 쓸 수 없다', async () => {
      await expect(service.create(user({ status: 'ON_LEAVE' }), input())).rejects.toMatchObject({ status: 403 });
    });
  });

  describe('수정과 삭제', () => {
    it('작성자만 고치고, 고치면 수정 시각을 남긴다', async () => {
      post.findUnique.mockResolvedValue(row({ authorId: 'm1', kind: 'NEWS' }));
      await service.update(user(), 'p1', { title: '새', body: '새 본문' });
      expect(post.update.mock.calls[0]![0]).toMatchObject({ where: { id: 'p1' }, data: { title: '새', body: '새 본문' } });
      expect(post.update.mock.calls[0]![0].data.editedAt).toBeInstanceOf(Date);
    });

    it('바뀐 것이 없으면 저장하지 않아 수정됨이 붙지 않는다', async () => {
      post.findUnique.mockResolvedValue(row({ authorId: 'm1', title: '제목', body: '본문' }));
      await service.update(user({ id: 'm1' }), 'p1', { title: '제목', body: '본문' });
      expect(post.update).not.toHaveBeenCalled();
    });

    it('운영진도 남의 글은 고칠 수 없다(403)', async () => {
      post.findUnique.mockResolvedValue(row({ authorId: 'm1', kind: 'NEWS' }));
      await expect(service.update(staff, 'p1', { title: '', body: '고침' })).rejects.toMatchObject({ status: 403 });
      expect(post.update).not.toHaveBeenCalled();
    });

    it('공지는 제목을 비울 수 없다(400)', async () => {
      post.findUnique.mockResolvedValue(row({ authorId: 's1' }));
      await expect(service.update(staff, 'p1', { title: '', body: '본문' })).rejects.toMatchObject({ status: 400 });
    });

    it('삭제: 작성자와 운영진은 되고 다른 단원은 403', async () => {
      post.findUnique.mockResolvedValue(row({ kind: 'NEWS', authorId: 'm2' }));
      await expect(service.remove(user(), 'p1')).rejects.toMatchObject({ status: 403 });
      await service.remove(staff, 'p1');
      expect(post.delete).toHaveBeenCalledWith({ where: { id: 'p1' } });
      post.findUnique.mockResolvedValue(row({ kind: 'NEWS', authorId: 'm1' }));
      await service.remove(user(), 'p1');
      expect(post.delete).toHaveBeenCalledTimes(2);
    });

    it('볼 수 없는 글은 지울 수도 없다(404)', async () => {
      post.findUnique.mockResolvedValue(
        row({ kind: 'NEWS', targetScope: 'PARTS', targetParts: [{ part: { id: 'cello', name: '첼로', sortOrder: 4 } }] }),
      );
      await expect(service.remove(user(), 'p1')).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('홈 요약', () => {
    it('가장 최근 공지와 안 읽은 수를 준다', async () => {
      post.findFirst.mockResolvedValue(row({ id: 'p9' }));
      post.count.mockResolvedValue(3);
      const home = await service.home(user());
      expect(home.unreadCount).toBe(3);
      expect(home.latestNotice).toMatchObject({ id: 'p9', unread: true });
      expect(post.findFirst.mock.calls[0]![0].where.AND).toContainEqual({ kind: 'NOTICE' });
      const where = post.count.mock.calls[0]![0].where;
      expect(where).toMatchObject({ kind: 'NOTICE', authorId: { not: 'm1' }, reads: { none: { memberId: 'm1' } } });
      expect(where.OR).toContainEqual({ targetParts: { some: { partId: 'flute' } } });
    });

    it('공지가 없으면 latestNotice가 null', async () => {
      post.findFirst.mockResolvedValue(null);
      post.count.mockResolvedValue(0);
      await expect(service.home(user())).resolves.toEqual({ unreadCount: 0, latestNotice: null });
    });
  });

  describe('반응', () => {
    beforeEach(() => post.findUnique.mockResolvedValue(row()));

    it('반응을 켜면 한 번만 저장하고 먼저 달린 순서로 수와 내 반응을 준다', async () => {
      postReaction.findMany
        .mockResolvedValueOnce([{ emoji: '👍' }])
        .mockResolvedValueOnce([
          { emoji: '👍', memberId: 'm2', member: { name: '이서연', avatarKey: 'avatars/m2/a_s.webp', part: { abbreviation: 'Vc', name: '첼로' } } },
          { emoji: '🎻', memberId: 'm1', member: { name: '김도윤', part: { abbreviation: null, name: '호른' } } },
          { emoji: '🎻', memberId: 'm2', member: { name: '이서연', part: null } },
        ]);
      const res = await service.react(user(), 'p1', { add: ['🎻', '🎻'], remove: [] });
      expect(postReaction.createMany).toHaveBeenCalledWith({
        data: [{ postId: 'p1', memberId: 'm1', emoji: '🎻' }], skipDuplicates: true,
      });
      expect(res).toEqual([
        { emoji: '👍', count: 1, mine: false, people: [{ id: 'm2', name: '이서연', partLabel: 'Vc', avatarUrl: 'https://cdn/avatars/m2/a_s.webp' }] },
        {
          emoji: '🎻', count: 2, mine: true,
          people: [{ id: 'm1', name: '김도윤', partLabel: '호른', avatarUrl: null }, { id: 'm2', name: '이서연', partLabel: null, avatarUrl: null }],
        },
      ]);
    });

    it('다시 누르면 내 반응만 지운다', async () => {
      await service.react(user(), 'p1', { add: [], remove: ['👍'] });
      expect(postReaction.deleteMany).toHaveBeenCalledWith({ where: { postId: 'p1', memberId: 'm1', emoji: { in: ['👍'] } } });
    });

    it('서로 다른 이모지가 30개를 넘으면 400', async () => {
      postReaction.findMany.mockResolvedValueOnce(Array.from({ length: 30 }, (_, i) => ({ emoji: `e${i}` })));
      await expect(service.react(user(), 'p1', { add: ['🎻'], remove: [] })).rejects.toMatchObject({ status: 400 });
      expect(postReaction.createMany).not.toHaveBeenCalled();
    });

    it('볼 수 없는 글에는 누를 수 없다(404)', async () => {
      post.findUnique.mockResolvedValue(
        row({ targetScope: 'PARTS', targetParts: [{ part: { id: 'cello', name: '첼로', sortOrder: 4 } }] }),
      );
      await expect(service.react(user(), 'p1', { add: ['👍'], remove: [] })).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('읽음 기록', () => {
    it('대상 단원이 공지를 열면 읽음을 남기고, 이미 있으면 그대로 둔다(skipDuplicates)', async () => {
      post.findUnique.mockResolvedValue(row());
      await service.markRead(user(), 'p1');
      expect(postRead.createMany).toHaveBeenCalledWith({
        data: [{ postId: 'p1', memberId: 'm1' }], skipDuplicates: true,
      });
    });

    it('소식, 내가 쓴 글, 대상이 아닌 운영진은 기록하지 않는다', async () => {
      post.findUnique.mockResolvedValue(row({ kind: 'NEWS' }));
      await service.markRead(user(), 'p1');
      post.findUnique.mockResolvedValue(row({ authorId: 'm1' }));
      await service.markRead(user(), 'p1');
      post.findUnique.mockResolvedValue(
        row({ targetScope: 'PARTS', targetParts: [{ part: { id: 'cello', name: '첼로', sortOrder: 4 } }] }),
      );
      await service.markRead(staff, 'p1');
      expect(postRead.createMany).not.toHaveBeenCalled();
    });

    it('볼 수 없는 글은 404', async () => {
      post.findUnique.mockResolvedValue(
        row({ targetScope: 'PARTS', targetParts: [{ part: { id: 'cello', name: '첼로', sortOrder: 4 } }] }),
      );
      await expect(service.markRead(user(), 'p1')).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('읽은 사람', () => {
    const m = (id: string, name: string, readAt: string | null, sortOrder = 1) => ({
      id, name, part: { name: '플루트', sortOrder }, postReads: readAt ? [{ readAt: new Date(readAt) }] : [],
    });
    beforeEach(() => {
      post.findUnique.mockResolvedValue(row());
      member.findMany.mockResolvedValue([
        m('a', '가', '2026-12-19T01:00:00Z'), m('b', '나', '2026-12-19T02:00:00Z'), m('c', '다', null, 2), m('d', '라', null, 1),
      ]);
    });

    it('읽은 사람은 최근 순, 안 읽은 사람은 운영진에게만 파트 순으로 준다', async () => {
      const res = await service.reads(staff, 'p1');
      expect(res).toMatchObject({ targetCount: 4, readCount: 2 });
      expect(res.reads.map((r) => r.name)).toEqual(['나', '가']);
      expect(res.unread!.map((r) => r.name)).toEqual(['라', '다']);
      const where = member.findMany.mock.calls[0]![0].where;
      expect(where).toMatchObject({ status: 'ACTIVE', id: { not: 's1' } });
    });

    it('일반 단원에게는 안 읽은 사람이 null이다', async () => {
      expect((await service.reads(user(), 'p1')).unread).toBeNull();
    });

    it('쓴 사람에게는 안 읽은 사람이 온다', async () => {
      post.findUnique.mockResolvedValue(row({ authorId: 'm1' }));
      expect((await service.reads(user({ id: 'm1' }), 'p1')).unread).toHaveLength(2);
    });

    it('파트 대상 공지는 그 파트 단원만 센다', async () => {
      post.findUnique.mockResolvedValue(
        row({ targetScope: 'PARTS', targetParts: [{ part: { id: 'flute', name: '플루트', sortOrder: 1 } }] }),
      );
      await service.reads(staff, 'p1');
      expect(member.findMany.mock.calls[0]![0].where.partId).toEqual({ in: ['flute'] });
    });

    it('소식은 400', async () => {
      post.findUnique.mockResolvedValue(row({ kind: 'NEWS' }));
      await expect(service.reads(user(), 'p1')).rejects.toMatchObject({ status: 400 });
    });
  });

  describe('작성 화면 선택지', () => {
    it('운영진은 공지를 쓰고 모든 공개 파트를 고른다', async () => {
      const a = { id: 'a', name: '바이올린', section: null, isActive: true };
      part.findMany.mockResolvedValue([a]);
      groupOptions.mockResolvedValue([{ key: 'g', name: '현악' }]);
      await expect(service.formOptions(staff)).resolves.toEqual({
        canWriteNotice: true, parts: [a], groups: [{ key: 'g', name: '현악' }],
      });
    });

    it('단원은 자기 파트만 고른다', async () => {
      const flute = { id: 'flute', name: '플루트', section: null, isActive: true };
      part.findUnique.mockResolvedValue(flute);
      await expect(service.formOptions(user())).resolves.toEqual({
        canWriteNotice: false, parts: [flute], groups: [],
      });
    });
  });
});

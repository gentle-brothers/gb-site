import { PostCommentsService } from './post-comments.service.js';

const user = (over = {}) => ({ id: 'm1', role: 'MEMBER', status: 'ACTIVE', partId: 'p1', ...over }) as never;
const row = (over = {}) => ({
  id: 'c1', postId: 'p', parentId: null, authorId: 'm1', body: '안녕하세요', hiddenAt: null, deletedAt: null,
  createdAt: new Date('2026-12-18T08:00:00Z'),
  author: { id: 'm1', name: '김도윤', avatarKey: null, part: { abbreviation: 'Hn', name: '호른' } },
  votes: [], ...over,
});

describe('글 댓글', () => {
  const comment = { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn(), count: vi.fn() };
  const vote = { upsert: vi.fn(), deleteMany: vi.fn(), findMany: vi.fn() };
  const posts = { visible: vi.fn() };
  const commented = vi.fn();
  const service = new PostCommentsService(
    { postComment: comment, postCommentVote: vote } as never, posts as never,
    { urlOf: () => null } as never, { commented } as never,
  );

  beforeEach(() => {
    vi.resetAllMocks();
    posts.visible.mockResolvedValue({});
  });

  it('답글을 부모 아래에 모으고, 지워진 댓글은 작성자와 본문을 내리지 않는다', async () => {
    comment.findMany.mockResolvedValue([
      row({ id: 'a', deletedAt: new Date(), body: '' }),
      row({ id: 'b', parentId: 'a', authorId: 'm2', author: { id: 'm2', name: '이서연', avatarKey: null, part: null } }),
    ]);
    const [a] = await service.list(user(), 'p');
    expect(a).toMatchObject({ id: 'a', status: 'DELETED', author: null, body: null, canDelete: false });
    expect(a.replies).toHaveLength(1);
    expect(a.replies[0]).toMatchObject({ id: 'b', status: 'VISIBLE', body: '안녕하세요', canDelete: false });
  });

  it('가려진 댓글은 본문을 주지 않고, 가리기는 운영진에게만 보인다', async () => {
    comment.findMany.mockResolvedValue([row({ hiddenAt: new Date() })]);
    const [mine] = await service.list(user(), 'p');
    expect(mine).toMatchObject({ status: 'HIDDEN', body: null, canHide: false, canDelete: true });
    const [seen] = await service.list(user({ id: 'm9', role: 'STAFF' }), 'p');
    expect(seen).toMatchObject({ canHide: true, canDelete: false });
  });

  it('투표 수와 내 투표를 센다', async () => {
    comment.findMany.mockResolvedValue([row({ votes: [{ memberId: 'm1', value: 'LIKE' }, { memberId: 'm2', value: 'LIKE' }, { memberId: 'm3', value: 'DISLIKE' }] })]);
    const [c] = await service.list(user(), 'p');
    expect(c).toMatchObject({ likes: 2, dislikes: 1, myVote: 'LIKE' });
  });

  describe('쓰기', () => {
    it('댓글을 만들고 알림을 예약한다', async () => {
      comment.create.mockResolvedValue(row());
      const dto = await service.create(user(), 'p', { body: '안녕하세요' });
      expect(comment.create).toHaveBeenCalledWith(expect.objectContaining({ data: { postId: 'p', authorId: 'm1', body: '안녕하세요', parentId: null } }));
      expect(commented).toHaveBeenCalledWith('c1');
      expect(dto.replies).toEqual([]);
    });

    it.each([
      ['다른 글의 댓글', { postId: 'other', parentId: null, deletedAt: null }],
      ['답글', { postId: 'p', parentId: 'x', deletedAt: null }],
      ['지워진 댓글', { postId: 'p', parentId: null, deletedAt: new Date() }],
    ])('%s에는 답글을 달 수 없다', async (_name, parent) => {
      comment.findUnique.mockResolvedValue(parent);
      await expect(service.create(user(), 'p', { body: 'x', parentId: 'c' })).rejects.toMatchObject({ status: 400 });
      expect(comment.create).not.toHaveBeenCalled();
    });
  });

  describe('지우기', () => {
    it('남의 댓글은 지울 수 없다. 운영진도 마찬가지다', async () => {
      comment.findUnique.mockResolvedValue(row({ authorId: 'm2' }));
      await expect(service.remove(user(), 'p', 'c1')).rejects.toMatchObject({ status: 403 });
      await expect(service.remove(user({ role: 'ADMIN' }), 'p', 'c1')).rejects.toMatchObject({ status: 403 });
    });

    it('답글이 없으면 바로 지운다', async () => {
      comment.findUnique.mockResolvedValue(row());
      comment.count.mockResolvedValue(0);
      await service.remove(user(), 'p', 'c1');
      expect(comment.delete).toHaveBeenCalledWith({ where: { id: 'c1' } });
    });

    it('답글이 있으면 자리만 남기고 본문을 비운다', async () => {
      comment.findUnique.mockResolvedValue(row());
      comment.count.mockResolvedValue(2);
      await service.remove(user(), 'p', 'c1');
      expect(comment.delete).not.toHaveBeenCalled();
      expect(comment.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'c1' }, data: expect.objectContaining({ body: '' }) }));
      expect(vote.deleteMany).toHaveBeenCalledWith({ where: { commentId: 'c1' } });
    });

    it('마지막 답글을 지우면 자리만 남은 부모도 함께 지운다', async () => {
      comment.findUnique
        .mockResolvedValueOnce(row({ id: 'r', parentId: 'a' }))
        .mockResolvedValueOnce({ id: 'a', deletedAt: new Date(), _count: { replies: 0 } });
      comment.count.mockResolvedValue(0);
      await service.remove(user(), 'p', 'r');
      expect(comment.delete).toHaveBeenCalledWith({ where: { id: 'r' } });
      expect(comment.delete).toHaveBeenCalledWith({ where: { id: 'a' } });
    });
  });

  describe('가리기와 투표', () => {
    it('가리기는 운영진만 한다', async () => {
      comment.findUnique.mockResolvedValue(row());
      await expect(service.setHidden(user(), 'p', 'c1', true)).rejects.toMatchObject({ status: 403 });
      await service.setHidden(user({ role: 'STAFF' }), 'p', 'c1', true);
      expect(comment.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: expect.objectContaining({ hiddenById: 'm1' }) });
    });

    it('가려지거나 지워진 댓글에는 투표할 수 없다', async () => {
      comment.findUnique.mockResolvedValue(row({ hiddenAt: new Date() }));
      await expect(service.vote(user(), 'p', 'c1', 'LIKE')).rejects.toMatchObject({ status: 400 });
    });

    it('투표를 바꾸거나 취소하고 합계를 돌려준다', async () => {
      comment.findUnique.mockResolvedValue(row());
      vote.findMany.mockResolvedValue([{ memberId: 'm1', value: 'DISLIKE' }]);
      const res = await service.vote(user(), 'p', 'c1', 'DISLIKE');
      expect(vote.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { value: 'DISLIKE' } }));
      expect(res).toEqual({ likes: 0, dislikes: 1, myVote: 'DISLIKE' });
      await service.vote(user(), 'p', 'c1', null);
      expect(vote.deleteMany).toHaveBeenCalledWith({ where: { commentId: 'c1', memberId: 'm1' } });
    });
  });
});

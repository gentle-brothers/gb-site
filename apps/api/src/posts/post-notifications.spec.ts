import { PostNotificationsService } from './post-notifications.service.js';

describe('공지와 소식 알림', () => {
  const prisma = { post: { findUnique: vi.fn() }, member: { findMany: vi.fn() }, postComment: { findUnique: vi.fn() } };
  const queue = { register: vi.fn(), scheduleNew: vi.fn() };
  const runner = { runDue: vi.fn() };
  const service = new PostNotificationsService(prisma as never, queue as never, runner as never);
  const job = { payload: { postId: 'p1' } } as never;
  const post = (over: object = {}) => ({
    id: 'p1', kind: 'NOTICE', title: '공지 제목', body: '<p>본문</p>', targetScope: 'ALL', authorId: 's1',
    targetParts: [] as { partId: string }[], author: { name: '운영' }, ...over,
  });
  const plan = () => (service as unknown as { createdPlan: (j: unknown) => Promise<{ memberIds: string[]; message: { title: string; body: string; url: string } } | null> }).createdPlan(job);

  beforeEach(() => {
    vi.resetAllMocks();
    runner.runDue.mockResolvedValue({ done: 1, canceled: 0, failed: 0 });
    prisma.member.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);
  });

  it('즉시 예약하고 바로 처리한다. 실패해도 던지지 않는다', async () => {
    await service.created('p1');
    expect(queue.scheduleNew.mock.calls[0]![0][0]).toMatchObject({ type: 'POST_CREATED', dedupeKey: 'POST_CREATED:p1' });
    expect(runner.runDue).toHaveBeenCalled();
    queue.scheduleNew.mockRejectedValue(new Error('x'));
    await expect(service.created('p1')).resolves.toBeUndefined();
  });

  it('공지: 글쓴이를 빼고 공지 알림을 끈 단원을 뺀다', async () => {
    prisma.post.findUnique.mockResolvedValue(post());
    const result = await plan();
    const where = prisma.member.findMany.mock.calls[0]![0].where;
    expect(where).toMatchObject({ status: 'ACTIVE', id: { not: 's1' } });
    expect(where.NOT).toEqual({ notificationPreference: { is: { notice: false } } });
    expect(result).toMatchObject({ memberIds: ['a', 'b'], message: { title: '새 공지가 올라왔어요', body: '공지 제목', url: '/board/posts/p1' } });
  });

  it('소식: 소식 알림 설정을 보고, 제목이 없으면 본문 앞부분을 쓴다. 파트 대상이면 그 파트만', async () => {
    prisma.post.findUnique.mockResolvedValue(
      post({ kind: 'NEWS', title: null, targetScope: 'PARTS', targetParts: [{ partId: 'flute' }] }),
    );
    const result = await plan();
    const where = prisma.member.findMany.mock.calls[0]![0].where;
    expect(where.NOT).toEqual({ notificationPreference: { is: { news: false } } });
    expect(where.partId).toEqual({ in: ['flute'] });
    expect(result!.message).toMatchObject({ title: '운영님의 새 소식', body: '본문' });
  });

  it('지워진 글은 보내지 않는다', async () => {
    prisma.post.findUnique.mockResolvedValue(null);
    await expect(plan()).resolves.toBeNull();
  });

  describe('댓글 알림', () => {
    const commentPlan = () => (service as unknown as { commentPlan: (j: unknown) => Promise<{ memberIds: string[]; message: { title: string } } | null> })
      .commentPlan({ payload: { commentId: 'c1' } });
    const comment = (over: object = {}) => ({
      body: '확인했어요', authorId: 'm3', postId: 'p1', deletedAt: null, hiddenAt: null,
      author: { name: '박서준' }, post: { authorId: 's1' }, parent: null, ...over,
    });

    it('댓글은 글쓴이에게, 답글은 글쓴이와 부모 댓글 쓴 사람에게 한 번씩 보낸다', async () => {
      prisma.postComment.findUnique.mockResolvedValue(comment());
      prisma.member.findMany.mockImplementation(async ({ where }) => where.id.in.map((id: string) => ({ id })));
      expect(await commentPlan()).toMatchObject({ memberIds: ['s1'], message: { title: '박서준님이 댓글을 남겼어요' } });
      prisma.postComment.findUnique.mockResolvedValue(comment({ parent: { authorId: 'm9' } }));
      expect(await commentPlan()).toMatchObject({ memberIds: ['s1', 'm9'], message: { title: '박서준님이 답글을 남겼어요' } });
      prisma.postComment.findUnique.mockResolvedValue(comment({ parent: { authorId: 's1' } }));
      expect((await commentPlan())?.memberIds).toEqual(['s1']);
    });

    it('내 글에 내가 단 댓글, 지워지거나 가려진 댓글은 보내지 않는다', async () => {
      prisma.postComment.findUnique.mockResolvedValue(comment({ authorId: 's1' }));
      expect(await commentPlan()).toBeNull();
      prisma.postComment.findUnique.mockResolvedValue(comment({ deletedAt: new Date() }));
      expect(await commentPlan()).toBeNull();
      prisma.postComment.findUnique.mockResolvedValue(comment({ hiddenAt: new Date() }));
      expect(await commentPlan()).toBeNull();
    });
  });
});

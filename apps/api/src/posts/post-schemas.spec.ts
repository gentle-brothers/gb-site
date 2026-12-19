import { createPostSchema, postListQuerySchema, postReactionEmojiSchema, updatePostSchema } from '@gentle-brothers/shared';

const part = '0190c2f0-0000-7000-8000-000000000001';

describe('글 스키마', () => {
  it('소식은 제목 없이 본문만 써도 되고, 대상은 전체가 기본이다', () => {
    const result = createPostSchema.parse({ kind: 'NEWS', body: '  오늘 연습 끝나고 밥 먹어요  ' });
    expect(result).toMatchObject({ title: '', body: '오늘 연습 끝나고 밥 먹어요', targetScope: 'ALL', partIds: [] });
  });

  it('공지는 제목이 필수', () => {
    const result = createPostSchema.safeParse({ kind: 'NOTICE', body: '내용' });
    expect(result.error?.issues[0]).toMatchObject({ path: ['title'], message: '공지는 제목을 입력해 주세요' });
    expect(createPostSchema.safeParse({ kind: 'NOTICE', title: '제목', body: '내용' }).success).toBe(true);
  });

  it('본문은 필수이고 길이 제한이 있다', () => {
    expect(createPostSchema.safeParse({ kind: 'NEWS', body: '   ' }).success).toBe(false);
    expect(createPostSchema.safeParse({ kind: 'NEWS', body: 'ㄱ'.repeat(30001) }).success).toBe(false);
    expect(createPostSchema.safeParse({ kind: 'NEWS', body: 'ㄱ'.repeat(30000) }).success).toBe(true);
    expect(createPostSchema.safeParse({ kind: 'NEWS', title: 'ㄱ'.repeat(61), body: '내용' }).success).toBe(false);
  });

  it('파트 대상은 파트가 있어야 하고, 전체 대상에는 파트를 둘 수 없다', () => {
    expect(createPostSchema.safeParse({ kind: 'NEWS', body: '내용', targetScope: 'PARTS' }).success).toBe(false);
    expect(createPostSchema.safeParse({ kind: 'NEWS', body: '내용', targetScope: 'ALL', partIds: [part] }).success).toBe(false);
    expect(createPostSchema.safeParse({ kind: 'NEWS', body: '내용', targetScope: 'PARTS', partIds: [part] }).success).toBe(true);
    expect(
      createPostSchema.safeParse({ kind: 'NEWS', body: '내용', targetScope: 'PARTS', partIds: [part, part] }).success,
    ).toBe(false);
  });

  it('종류가 없거나 틀리면 거절한다', () => {
    expect(createPostSchema.safeParse({ body: '내용' }).success).toBe(false);
    expect(createPostSchema.safeParse({ kind: 'ETC', body: '내용' }).success).toBe(false);
  });

  it('수정은 종류와 대상을 받지 않는다', () => {
    const result = updatePostSchema.parse({ title: '제목', body: '본문', kind: 'NOTICE', partIds: [part] });
    expect(Object.keys(result).sort()).toEqual(['body', 'title']);
  });

  it('목록 조회는 쪽 크기 기본 20, 최대 50', () => {
    expect(postListQuerySchema.parse({}).limit).toBe(20);
    expect(postListQuerySchema.parse({ limit: '30', kind: 'NEWS' })).toMatchObject({ limit: 30, kind: 'NEWS' });
    expect(postListQuerySchema.safeParse({ limit: '51' }).success).toBe(false);
  });

  it('반응은 이모지 한 개만 받는다(피부색, 가족, 국기, 키캡 포함)', () => {
    for (const ok of ['👍', '❤️', '👍🏽', '👨‍👩‍👧', '🇰🇷', '1️⃣', '🎻']) {
      expect(postReactionEmojiSchema.safeParse(ok).success, ok).toBe(true);
    }
    for (const bad of ['', 'a', '1', '좋아요', '👍👍a', '<b>', ' 👍']) {
      expect(postReactionEmojiSchema.safeParse(bad).success, bad).toBe(false);
    }
  });
});

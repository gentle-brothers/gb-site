import { AvatarService } from './avatar.service.js';

describe('프로필 사진', () => {
  const member = { findUnique: vi.fn(), update: vi.fn() };
  const storage = {
    isTmpKeyOf: (id: string, key: string) => key.startsWith(`tmp/${id}/`),
    newTmpKey: (id: string) => `tmp/${id}/x`,
    presignUpload: vi.fn(),
    inspect: vi.fn(),
    move: vi.fn(),
    remove: vi.fn(),
    urlOf: (key: string | null) => (key ? `https://cdn/${key}` : null),
  };
  const service = new AvatarService({ member } as never, storage as never);
  const input = { smallKey: 'tmp/m1/a', largeKey: 'tmp/m1/b' };

  beforeEach(() => {
    vi.resetAllMocks();
    storage.inspect.mockImplementation(async (key: string) => ({ size: key.endsWith('a') ? 10_000 : 100_000, contentType: 'image/webp' }));
    member.findUnique.mockResolvedValue({ avatarKey: null });
  });

  it('남의 임시 파일로는 저장할 수 없다', async () => {
    await expect(service.save('m2', input)).rejects.toMatchObject({ status: 400 });
    expect(storage.move).not.toHaveBeenCalled();
  });

  it('올라오지 않았거나 형식이 다르면 거절한다', async () => {
    storage.inspect.mockResolvedValueOnce(null);
    await expect(service.save('m1', input)).rejects.toMatchObject({ status: 400 });
    storage.inspect.mockImplementation(async (key: string) => ({ size: 10, contentType: key.endsWith('a') ? 'image/webp' : 'image/jpeg' }));
    await expect(service.save('m1', input)).rejects.toMatchObject({ status: 400 });
  });

  it('용량이 한도를 넘으면 거절한다', async () => {
    storage.inspect.mockResolvedValue({ size: 5 * 1024 * 1024, contentType: 'image/webp' });
    await expect(service.save('m1', input)).rejects.toMatchObject({ status: 400 });
  });

  it('작은 사진과 큰 사진을 정식 경로로 옮기고 저장하며, 옛 사진을 지운다', async () => {
    member.findUnique.mockResolvedValue({ avatarKey: 'avatars/m1/old_s.webp' });
    const res = await service.save('m1', input);
    const smallKey = member.update.mock.calls[0][0].data.avatarKey as string;
    expect(smallKey).toMatch(/^avatars\/m1\/[0-9a-f-]{36}_s\.webp$/);
    expect(storage.move).toHaveBeenCalledWith('tmp/m1/b', smallKey.replace('_s.', '_l.'), expect.objectContaining({ contentType: 'image/webp' }));
    expect(storage.remove).toHaveBeenCalledWith(['avatars/m1/old_s.webp', 'avatars/m1/old_l.webp']);
    expect(res.avatarUrl).toBe(`https://cdn/${smallKey}`);
  });

  it('사진을 지우면 저장소 파일도 지우고, 사진이 없으면 아무 일도 하지 않는다', async () => {
    await service.remove('m1');
    expect(member.update).not.toHaveBeenCalled();
    member.findUnique.mockResolvedValue({ avatarKey: 'avatars/m1/old_s.jpg' });
    await service.remove('m1');
    expect(member.update).toHaveBeenCalledWith({ where: { id: 'm1' }, data: { avatarKey: null } });
    expect(storage.remove).toHaveBeenCalledWith(['avatars/m1/old_s.jpg', 'avatars/m1/old_l.jpg']);
  });
});

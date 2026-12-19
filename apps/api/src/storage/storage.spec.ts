import { StorageService } from './storage.service.js';

const config = (values: Record<string, string>) => ({ get: (k: string) => values[k] }) as never;
const full = {
  R2_ACCOUNT_ID: 'acct', R2_ACCESS_KEY_ID: 'key', R2_SECRET_ACCESS_KEY: 'secret',
  R2_BUCKET: 'bucket', R2_PUBLIC_URL: 'https://cdn.example.com/',
};

describe('StorageService', () => {
  it('설정이 하나라도 없으면 꺼져 있고, 쓰려 하면 503을 준다', async () => {
    const service = new StorageService(config({ ...full, R2_BUCKET: '' }));
    expect(service.isConfigured()).toBe(false);
    await expect(service.presignUpload('tmp/m/a', 'image/webp', 10)).rejects.toMatchObject({ status: 503 });
  });

  it('임시 키는 단원별 경로이고, 남의 임시 키나 경로 탈출은 거절한다', () => {
    const service = new StorageService(config(full));
    const key = service.newTmpKey('m1');
    expect(key).toMatch(/^tmp\/m1\/[0-9a-f-]{36}$/);
    expect(service.isTmpKeyOf('m1', key)).toBe(true);
    expect(service.isTmpKeyOf('m2', key)).toBe(false);
    expect(service.isTmpKeyOf('m1', 'tmp/m1/../m2/x')).toBe(false);
    expect(service.isTmpKeyOf('m1', 'posts/m1/x')).toBe(false);
  });

  it('올리기 주소는 형식과 크기를 서명에 넣는다', async () => {
    const service = new StorageService(config(full));
    const ticket = await service.presignUpload('tmp/m1/a', 'image/webp', 1234);
    const url = new URL(ticket.url);
    expect(url.host).toBe('bucket.acct.r2.cloudflarestorage.com');
    expect(url.pathname).toBe('/tmp/m1/a');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain('content-length');
    expect(url.searchParams.get('X-Amz-SignedHeaders')).toContain('content-type');
    expect(ticket.headers).toEqual({ 'Content-Type': 'image/webp' });
  });

  it('공개 주소는 끝의 /를 정리해 붙인다', () => {
    expect(new StorageService(config(full)).publicUrl('avatars/m1/a.webp')).toBe('https://cdn.example.com/avatars/m1/a.webp');
  });
});

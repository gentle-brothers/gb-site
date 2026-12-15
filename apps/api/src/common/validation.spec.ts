import { createPartSchema, signupRequestSchema } from '@gentle-brothers/shared';
import { createSchemaPipe } from './validation.js';

const body = (schema: unknown) => ({ type: 'body' as const, schema });

describe('전역 스키마 파이프', () => {
  const pipe = createSchemaPipe();

  it('변환을 적용한 값을 넘긴다', async () => {
    await expect(
      pipe.transform({ name: ' 하프 ' }, body(createPartSchema) as never),
    ).resolves.toEqual({ name: '하프' });
  });

  it('실패하면 code, message, details.issues가 있는 400을 던진다', async () => {
    await expect(
      pipe.transform({ name: '   ' }, body(createPartSchema) as never),
    ).rejects.toMatchObject({
      status: 400,
      response: {
        code: 'VALIDATION_FAILED',
        message: '파트 이름을 입력해 주세요',
        details: { issues: [{ path: ['name'], message: '파트 이름을 입력해 주세요' }] },
      },
    });
  });

  it('여러 항목이 틀리면 첫 이유를 message로, 전부를 issues로 준다', async () => {
    const error = await pipe
      .transform({ partId: 'x', name: '', kakaoTalkId: '', privacyConsent: false }, body(signupRequestSchema) as never)
      .catch((e: unknown) => e as { response: { details: { issues: unknown[] } } });
    expect(error.response.details.issues).toHaveLength(4);
  });

  it('스키마가 없는 파라미터는 그대로 통과한다', async () => {
    await expect(pipe.transform('x', { type: 'param' })).resolves.toBe('x');
  });
});

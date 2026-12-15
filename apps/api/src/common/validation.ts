import { BadRequestException, StandardSchemaValidationPipe } from '@nestjs/common';
import { ApiErrorCode } from '@gentle-brothers/shared';

interface Issue {
  message: string;
  path?: ReadonlyArray<PropertyKey | { key: PropertyKey }>;
}

const pathOf = (issue: Issue) =>
  (issue.path ?? []).map((segment) =>
    String(typeof segment === 'object' ? segment.key : segment),
  );

/**
 * `@Body({ schema })` 같은 zod 검증을 실제로 실행하는 전역 파이프.
 * 변환(공백 제거 등)을 적용한 값을 컨트롤러에 넘기고, 실패하면 설계서의 오류 형식으로 400을 돌려준다.
 */
export const createSchemaPipe = () =>
  new StandardSchemaValidationPipe({
    exceptionFactory: (issues: readonly Issue[]) =>
      new BadRequestException({
        code: ApiErrorCode.VALIDATION_FAILED,
        message: issues[0]?.message ?? '입력한 내용을 확인해 주세요',
        details: {
          issues: issues.map((issue) => ({
            path: pathOf(issue),
            message: issue.message,
          })),
        },
      }),
  });

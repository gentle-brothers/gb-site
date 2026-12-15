import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** 로그인 없이 접근할 수 있는 엔드포인트. 기본은 로그인 필수다. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

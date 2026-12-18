import { z } from 'zod';

export const NAME_MAX_LENGTH = 30;
export const KAKAO_TALK_ID_MAX_LENGTH = 50;

/** 010-1234-5678, 01012345678 같은 입력을 받아 숫자만 남긴다. 빈 문자열은 입력하지 않은 것으로 본다. */
export const phoneSchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined)
  .refine((value) => value === undefined || /^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(value), {
    error: '전화번호 형식이 맞지 않아요',
  })
  .transform((value) => value?.replaceAll('-', ''));

export const kakaoTalkIdSchema = z
  .string()
  .trim()
  .min(1, { error: '카카오톡 ID를 입력해 주세요' })
  .max(KAKAO_TALK_ID_MAX_LENGTH, { error: `카카오톡 ID는 ${KAKAO_TALK_ID_MAX_LENGTH}자까지 입력할 수 있어요` });

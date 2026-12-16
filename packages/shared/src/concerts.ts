import { z } from 'zod';

export const CONCERT_NAME_MAX_LENGTH = 50;
export const PIECE_TITLE_MAX_LENGTH = 100;
export const PIECE_COMPOSER_MAX_LENGTH = 50;

const concertName = z
  .string()
  .trim()
  .min(1, { error: '공연 이름을 입력해 주세요' })
  .max(CONCERT_NAME_MAX_LENGTH, { error: `공연 이름은 ${CONCERT_NAME_MAX_LENGTH}자까지 입력할 수 있어요` });

/** 공연 추가와 수정 (ST-13). 날짜는 'YYYY-MM-DD'. 수정은 전체를 다시 보낸다. */
export const concertInputSchema = z.object({
  name: concertName,
  date: z.iso.date({ error: '공연 날짜를 골라 주세요' }),
  isCurrent: z.boolean(),
});
export type ConcertInput = z.infer<typeof concertInputSchema>;

/** 연주회의 1부, 2부 */
export const PIECE_HALVES = [1, 2] as const;
export type PieceHalf = (typeof PIECE_HALVES)[number];

const half = z.literal(PIECE_HALVES, { error: '1부인지 2부인지 골라 주세요' });

export const pieceInputSchema = z.object({
  half: half.default(1),
  title: z
    .string()
    .trim()
    .min(1, { error: '곡 이름을 입력해 주세요' })
    .max(PIECE_TITLE_MAX_LENGTH, { error: `곡 이름은 ${PIECE_TITLE_MAX_LENGTH}자까지 입력할 수 있어요` }),
  composer: z
    .string()
    .trim()
    .max(PIECE_COMPOSER_MAX_LENGTH, { error: `작곡가는 ${PIECE_COMPOSER_MAX_LENGTH}자까지 입력할 수 있어요` })
    .default(''),
});
export type PieceInput = z.infer<typeof pieceInputSchema>;

/** 곡 순서 바꾸기: 그 공연의 곡을 원하는 순서로, 몇 부인지와 함께 모두 보낸다. */
export const pieceOrderSchema = z.object({
  pieces: z
    .array(z.object({ id: z.uuid(), half }))
    .min(1)
    .refine((list) => new Set(list.map((p) => p.id)).size === list.length, {
      error: '같은 곡이 두 번 들어 있어요',
    }),
});
export type PieceOrderInput = z.infer<typeof pieceOrderSchema>;

export interface PieceDto {
  id: string;
  title: string;
  composer: string;
  half: PieceHalf;
}

export interface ConcertDto {
  id: string;
  name: string;
  date: string;
  isCurrent: boolean;
  /** 1부, 2부 순이고 각 부 안에서는 연주 순서대로 */
  pieces: PieceDto[];
}

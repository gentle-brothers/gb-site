import { z } from 'zod';

export const PART_NAME_MAX_LENGTH = 30;

/** 파트의 악기군 (표시 순서대로) */
export const PartSection = {
  BRASS: 'BRASS',
  WOODWIND: 'WOODWIND',
  STRINGS: 'STRINGS',
  PERCUSSION_PIANO: 'PERCUSSION_PIANO',
  CONDUCTOR: 'CONDUCTOR',
} as const;
export type PartSection = (typeof PartSection)[keyof typeof PartSection];

export const PART_SECTION_LABEL: Record<PartSection, string> = {
  BRASS: '금관악기',
  WOODWIND: '목관악기',
  STRINGS: '현악기',
  PERCUSSION_PIANO: '퍼커션·피아노',
  CONDUCTOR: '지휘',
};
export const PART_SECTIONS = Object.keys(PART_SECTION_LABEL) as PartSection[];

export const PART_ABBREVIATION_MAX_LENGTH = 6;

/** 참석 명단에서 이름 옆에 붙는 악기 약어(Fl, Tpt 등). 빈 값은 지운다. */
const abbreviationSchema = z
  .string()
  .trim()
  .max(PART_ABBREVIATION_MAX_LENGTH, { error: `약어는 ${PART_ABBREVIATION_MAX_LENGTH}자까지 입력할 수 있어요` })
  .transform((value) => value || null)
  .nullable()
  .optional();

const sectionSchema = z.enum(PART_SECTIONS as [PartSection, ...PartSection[]]);

const partNameSchema = z
  .string()
  .trim()
  .min(1, { error: '파트 이름을 입력해 주세요' })
  .max(PART_NAME_MAX_LENGTH, {
    error: `파트 이름은 ${PART_NAME_MAX_LENGTH}자까지 입력할 수 있어요`,
  });

/** 파트 추가 (ST-10). 순서는 맨 뒤, 공개 상태로 만든다. */
export const createPartSchema = z.object({
  name: partNameSchema,
  section: sectionSchema.nullable().optional(),
  abbreviation: abbreviationSchema,
});
export type CreatePartRequest = z.infer<typeof createPartSchema>;

/** 파트 수정 (ST-10). 이름과 공개 여부 중 바꿀 것만 보낸다. 파트는 삭제하지 않는다. */
export const updatePartSchema = z
  .object({
    name: partNameSchema.optional(),
    isActive: z.boolean().optional(),
    /** null이면 악기군 지정을 지운다. */
    section: sectionSchema.nullable().optional(),
    abbreviation: abbreviationSchema,
  })
  .refine(
    (value) =>
      value.name !== undefined ||
      value.isActive !== undefined ||
      value.section !== undefined ||
      value.abbreviation !== undefined,
    {
      error: '바꿀 내용이 없어요',
    },
  );
export type UpdatePartRequest = z.infer<typeof updatePartSchema>;

/** 순서 변경 (ST-10). 모든 파트의 id를 새 순서대로 보낸다. */
export const reorderPartsSchema = z.object({
  ids: z.array(z.uuid()).min(1),
});
export type ReorderPartsRequest = z.infer<typeof reorderPartsSchema>;

/** 파트 관리 목록의 한 행 */
export interface PartSummary {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  section: PartSection | null;
  abbreviation: string | null;
  /** 활동, 휴단 단원 수(승인 대기와 탈단은 제외) */
  memberCount: number;
}

/** 가입 신청의 파트 선택지(공개된 파트만) */
export interface PartOption {
  id: string;
  name: string;
  section: PartSection | null;
}

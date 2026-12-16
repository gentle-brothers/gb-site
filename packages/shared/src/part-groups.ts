import { z } from 'zod';
import { PART_SECTION_LABEL, type PartSection } from './parts.js';

export const PART_GROUP_NAME_MAX_LENGTH = 30;

const reservedNames = new Set<string>(Object.values(PART_SECTION_LABEL));

const nameSchema = z
  .string()
  .trim()
  .min(1, { error: '묶음 이름을 입력해 주세요' })
  .max(PART_GROUP_NAME_MAX_LENGTH, {
    error: `묶음 이름은 ${PART_GROUP_NAME_MAX_LENGTH}자까지 입력할 수 있어요`,
  })
  // 일정 선택지에 기본 묶음(악기군)과 함께 나오므로 같은 이름은 막는다.
  .refine((name) => !reservedNames.has(name), { error: '기본 묶음(악기군)과 같은 이름은 쓸 수 없어요' });

const partIdsSchema = z
  .array(z.uuid())
  .min(1, { error: '파트를 하나 이상 골라 주세요' })
  .refine((ids) => new Set(ids).size === ids.length, { error: '같은 파트를 두 번 고를 수 없어요' });

/** 사용자 정의 파트 묶음 추가 (ST-09). 순서는 맨 뒤 */
export const createPartGroupSchema = z.object({ name: nameSchema, partIds: partIdsSchema });
export type CreatePartGroupRequest = z.infer<typeof createPartGroupSchema>;

export const updatePartGroupSchema = z
  .object({ name: nameSchema, partIds: partIdsSchema })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { error: '바꿀 항목이 없어요' });
export type UpdatePartGroupRequest = z.infer<typeof updatePartGroupSchema>;

/** 순서 변경. 모든 사용자 정의 묶음의 id를 새 순서대로 보낸다. */
export const reorderPartGroupsSchema = z.object({ ids: z.array(z.uuid()).min(1) });
export type ReorderPartGroupsRequest = z.infer<typeof reorderPartGroupsSchema>;

export interface PartGroupMember {
  id: string;
  name: string;
  section: PartSection | null;
  /** false면 비공개 파트라 일정 대상으로 펼칠 때 빠진다 */
  isActive: boolean;
}

export interface PartGroupSummary {
  id: string;
  name: string;
  sortOrder: number;
  parts: PartGroupMember[];
}

/** 기본 묶음: 공개 파트를 악기군별로 묶은 것. 저장하지 않고 조회할 때 만든다. */
export interface DefaultPartGroup {
  section: PartSection;
  name: string;
  parts: PartGroupMember[];
}

export interface PartGroupList {
  defaults: DefaultPartGroup[];
  custom: PartGroupSummary[];
}

/** 일정 대상 선택지. partIds는 지금 공개 중인 파트만. 일정에는 이 파트들을 펼쳐 저장한다. */
export interface PartGroupOption {
  /** 'DEFAULT'는 악기군 코드, 'CUSTOM'은 묶음 id */
  key: string;
  kind: 'DEFAULT' | 'CUSTOM';
  name: string;
  partIds: string[];
}

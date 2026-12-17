import { z } from 'zod';

export const VENUE_NAME_MAX_LENGTH = 50;
export const VENUE_ADDRESS_MAX_LENGTH = 200;
/** 입장 허용 반경(미터). 기본 500, 범위 100~2000 */
export const VENUE_RADIUS_DEFAULT = 500;
export const VENUE_RADIUS_MIN = 100;
export const VENUE_RADIUS_MAX = 2000;

const nameSchema = z
  .string()
  .trim()
  .min(1, { error: '장소 이름을 입력해 주세요' })
  .max(VENUE_NAME_MAX_LENGTH, { error: `장소 이름은 ${VENUE_NAME_MAX_LENGTH}자까지 입력할 수 있어요` });

const addressSchema = z
  .string()
  .trim()
  .min(1, { error: '주소를 검색해서 골라 주세요' })
  .max(VENUE_ADDRESS_MAX_LENGTH, { error: `주소는 ${VENUE_ADDRESS_MAX_LENGTH}자까지 입력할 수 있어요` });

const latSchema = z
  .number({ error: '지도에서 위치를 골라 주세요' })
  .min(-90, { error: '위도가 올바르지 않아요' })
  .max(90, { error: '위도가 올바르지 않아요' });

const lngSchema = z
  .number({ error: '지도에서 위치를 골라 주세요' })
  .min(-180, { error: '경도가 올바르지 않아요' })
  .max(180, { error: '경도가 올바르지 않아요' });

const radiusSchema = z
  .number({ error: '반경을 숫자로 입력해 주세요' })
  .int({ error: '반경은 정수(미터)로 입력해 주세요' })
  .min(VENUE_RADIUS_MIN, { error: `반경은 ${VENUE_RADIUS_MIN}m 이상이에요` })
  .max(VENUE_RADIUS_MAX, { error: `반경은 ${VENUE_RADIUS_MAX}m까지 입력할 수 있어요` });

/** 장소 추가 (ST-03). 반경을 빼면 기본 500m. 만들 때는 항상 사용 중 상태다. */
export const createVenueSchema = z.object({
  name: nameSchema,
  address: addressSchema,
  lat: latSchema,
  lng: lngSchema,
  radiusM: radiusSchema.default(VENUE_RADIUS_DEFAULT),
});
export type CreateVenueRequest = z.infer<typeof createVenueSchema>;

/** 일정 화면에서 바로 입력하는 장소. keep은 장소 목록에 남길지이고 운영진만 쓸 수 있다. */
export const eventVenueSchema = createVenueSchema.extend({ keep: z.boolean().default(false) });
export type EventVenueRequest = z.infer<typeof eventVenueSchema>;

/** 장소 수정. 보낸 항목만 바꾼다. 장소는 지우지 않고 isActive=false로 끈다. */
export const updateVenueSchema = z
  .object({
    name: nameSchema,
    address: addressSchema,
    lat: latSchema,
    lng: lngSchema,
    radiusM: radiusSchema,
    isActive: z.boolean(),
    isOneOff: z.boolean(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, { error: '바꿀 항목이 없어요' })
  // 좌표와 주소는 한 쌍이라 따로 바꾸면 주소와 핀이 어긋난다.
  .refine((v) => (v.lat === undefined) === (v.lng === undefined), {
    error: '위도와 경도는 함께 보내야 해요',
    path: ['lat'],
  });
export type UpdateVenueRequest = z.infer<typeof updateVenueSchema>;

/** 장소 관리 목록의 한 줄 */
export interface VenueSummary {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  radiusM: number;
  isActive: boolean;
  /** 일정에서 한 번 쓰려고 입력한 장소 */
  isOneOff: boolean;
  /** 이 장소를 가장 최근에 쓴 일정의 제목 */
  lastEventTitle: string | null;
  /** 이 장소를 쓰는 일정 수(취소된 일정 포함). 0이 아니면 비활성화만 할 수 있다 */
  eventCount: number;
}

/** 일정 등록의 선택지. 사용 중인 장소만 나온다. */
export type VenueOption = Pick<VenueSummary, 'id' | 'name' | 'address' | 'lat' | 'lng' | 'radiusM'>;

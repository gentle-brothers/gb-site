import {
  createPartSchema,
  reorderPartsSchema,
  updatePartSchema,
} from '@gentle-brothers/shared';
import {
  ALLOW_NEW_MEMBER_KEY,
  ALLOW_PENDING_KEY,
} from '../common/member-access.decorator.js';
import { ROLES_KEY } from '../common/roles.decorator.js';
import { PartsController } from './parts.controller.js';

const proto = PartsController.prototype as unknown as Record<string, object>;
const meta = (key: string, method: string) =>
  Reflect.getMetadata(key, proto[method] as object) as unknown;

describe('PartsController 권한 표시', () => {
  it.each(['list', 'create', 'reorder', 'update'])('%s는 운영진 이상만', (method) => {
    expect(meta(ROLES_KEY, method)).toBe('STAFF');
  });

  it('가입 신청 선택지는 로그인만 하면 되고 승인 전 신청자와 신입도 부를 수 있다', () => {
    expect(meta(ROLES_KEY, 'options')).toBeUndefined();
    expect(meta(ALLOW_PENDING_KEY, 'options')).toBe(true);
    expect(meta(ALLOW_NEW_MEMBER_KEY, 'options')).toBe(true);
  });

  it('운영진 전용 엔드포인트는 신입에게 열지 않는다는 기본값을 유지한다', () => {
    for (const method of ['list', 'create', 'reorder', 'update']) {
      expect(meta(ALLOW_NEW_MEMBER_KEY, method)).toBeUndefined();
      expect(meta(ALLOW_PENDING_KEY, method)).toBeUndefined();
    }
  });
});

describe('파트 요청 스키마', () => {
  it('이름은 앞뒤 공백을 지우고 비어 있으면 거절한다', () => {
    expect(createPartSchema.parse({ name: ' 하프 ' }).name).toBe('하프');
    expect(createPartSchema.safeParse({ name: '  ' }).success).toBe(false);
  });

  it('수정은 바꿀 내용이 하나는 있어야 한다', () => {
    expect(updatePartSchema.safeParse({}).success).toBe(false);
    expect(updatePartSchema.safeParse({ isActive: false }).success).toBe(true);
  });

  it('순서 변경은 uuid 목록이어야 한다', () => {
    expect(reorderPartsSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(reorderPartsSchema.safeParse({ ids: ['x'] }).success).toBe(false);
  });
});

import { SetMetadata } from '@nestjs/common';

export const ALLOW_BEFORE_INFO_KEY = 'allowBeforeInfo';
export const ALLOW_NEW_MEMBER_KEY = 'allowNewMember';

/**
 * 초대 코드로 연결한 뒤 남은 정보를 적기 전에도 호출할 수 있는 엔드포인트.
 * 내 정보 작성, 로그아웃처럼 그때 써야 하는 기능에만 붙인다.
 */
export const AllowBeforeInfo = () => SetMetadata(ALLOW_BEFORE_INFO_KEY, true);

/**
 * 신입(memberType=NEW)도 호출할 수 있는 엔드포인트.
 * 신입은 허용 목록 방식이라 이 데코레이터가 없으면 기본으로 막힌다(기획서 4.1.1.1).
 */
export const AllowNewMember = () => SetMetadata(ALLOW_NEW_MEMBER_KEY, true);

import { SetMetadata } from '@nestjs/common';

export const ALLOW_PENDING_KEY = 'allowPending';
export const ALLOW_NEW_MEMBER_KEY = 'allowNewMember';

/**
 * 승인 대기(PENDING) 단원도 호출할 수 있는 엔드포인트.
 * 가입 신청, 내 신청 조회, 내 정보, 로그아웃처럼 승인 전에 써야 하는 기능에만 붙인다.
 */
export const AllowPending = () => SetMetadata(ALLOW_PENDING_KEY, true);

/**
 * 신입(memberType=NEW)도 호출할 수 있는 엔드포인트.
 * 신입은 허용 목록 방식이라 이 데코레이터가 없으면 기본으로 막힌다(기획서 4.1.1.1).
 */
export const AllowNewMember = () => SetMetadata(ALLOW_NEW_MEMBER_KEY, true);

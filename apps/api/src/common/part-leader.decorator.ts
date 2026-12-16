import { SetMetadata } from '@nestjs/common';

export const ALLOW_PART_LEADER_KEY = 'allowPartLeader';
export const PART_SCOPE_KEY = 'partScope';

/** 파트 id가 요청의 어디에 들어 있는지. */
export interface PartScopeSource {
  in: 'params' | 'query' | 'body';
  key: string;
}

/**
 * `@Roles(Role.STAFF)`인 엔드포인트를 파트장도 쓸 수 있게 연다(기획서 2절: 자기 파트 임시 출석 승인).
 * 파트장 여부가 권한(role)과 따로라서 필요하다. 열 때는 반드시 파트 범위를 함께 거는 것이 안전하다.
 * 범위는 요청에 파트 id가 있으면 `@PartScope()`로, 대상 자원에서 파트를 알아내야 하면 서비스에서 `assertPartAccess()`로 검사한다.
 * 관리자 전용(`@Roles(Role.ADMIN)`) 엔드포인트는 이 표시가 있어도 파트장에게 열리지 않는다.
 */
export const AllowPartLeader = () => SetMetadata(ALLOW_PART_LEADER_KEY, true);

/**
 * 파트장은 요청에 든 파트 id가 자기 파트일 때만 통과시킨다. 운영진 이상은 모든 파트에 접근한다.
 * 예: `@PartScope({ in: 'params', key: 'partId' })`
 */
export const PartScope = (source: PartScopeSource) => SetMetadata(PART_SCOPE_KEY, source);

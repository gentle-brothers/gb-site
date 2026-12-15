export interface OAuthProfile {
  /** 로그인 수단이 주는 고유 번호. AuthAccount.providerUserId로 쓴다. */
  id: string;
  /** 가입 대기 단원의 임시 이름으로 쓴다. 실명은 가입 신청에서 받는다. */
  nickname: string | null;
}

/** 카카오, 구글처럼 인가 코드 방식 로그인 수단이 구현하는 공통 인터페이스. */
export interface OAuthClient {
  buildAuthorizeUrl(state: string): string;
  fetchProfile(code: string): Promise<OAuthProfile>;
}

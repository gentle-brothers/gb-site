export const ACCESS_COOKIE = 'gb_access';
export const REFRESH_COOKIE = 'gb_refresh';
export const OAUTH_STATE_COOKIE = 'gb_oauth_state';
/** 계정 연결 흐름일 때만 붙는 서명 토큰 쿠키 */
export const OAUTH_LINK_COOKIE = 'gb_oauth_link';

/** 코드 확인 전의 로그인 계정을 담은 서명 쿠키 */
export const INVITE_COOKIE = 'gb_invite';
export const INVITE_TICKET_TTL_MS = 30 * 60 * 1000; // 30분

export const ACCESS_TTL_SEC = 15 * 60; // 15분
export const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30일
export const OAUTH_STATE_TTL_MS = 10 * 60 * 1000; // 10분

/** 리프레시 쿠키는 인증 경로에만 보낸다. */
export const AUTH_COOKIE_PATH = '/api/v1/auth';

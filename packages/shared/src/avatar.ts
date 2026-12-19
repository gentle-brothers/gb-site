import { z } from 'zod';

/** 프로필 사진: 화면 표시용 작은 사진과 크게 보기용 큰 사진을 함께 올린다. */
export const AVATAR_SMALL_SIZE = 256;
export const AVATAR_LARGE_SIZE = 1024;
export const AVATAR_SMALL_MAX_BYTES = 200 * 1024;
export const AVATAR_LARGE_MAX_BYTES = 1024 * 1024;
export const AVATAR_CONTENT_TYPES = ['image/webp', 'image/jpeg'] as const;

export const avatarUploadRequestSchema = z.object({
  contentType: z.enum(AVATAR_CONTENT_TYPES),
  smallSize: z.number().int().min(1).max(AVATAR_SMALL_MAX_BYTES),
  largeSize: z.number().int().min(1).max(AVATAR_LARGE_MAX_BYTES),
});
export type AvatarUploadRequest = z.infer<typeof avatarUploadRequestSchema>;

export const saveAvatarSchema = z.object({
  smallKey: z.string().min(1).max(200),
  largeKey: z.string().min(1).max(200),
});
export type SaveAvatarRequest = z.infer<typeof saveAvatarSchema>;

export interface AvatarUploadTicket {
  url: string;
  key: string;
  headers: Record<string, string>;
}
export interface AvatarUploadResponse {
  small: AvatarUploadTicket;
  large: AvatarUploadTicket;
}
export interface AvatarDto {
  /** 작은 사진 주소. 사진이 없으면 null */
  avatarUrl: string | null;
}

/** 작은 사진 주소로 큰 사진 주소를 만든다(같은 이름에서 `_s.`만 `_l.`로 다르다). */
export function avatarLargeUrl(smallUrl: string): string {
  return smallUrl.replace(/_s\.(webp|jpe?g)$/, '_l.$1');
}

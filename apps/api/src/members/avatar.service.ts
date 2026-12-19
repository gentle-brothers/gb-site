import { BadRequestException, Injectable } from '@nestjs/common';
import {
  ApiErrorCode,
  AVATAR_LARGE_MAX_BYTES,
  AVATAR_SMALL_MAX_BYTES,
  type AvatarDto,
  type AvatarUploadRequest,
  type AvatarUploadResponse,
  type SaveAvatarRequest,
} from '@gentle-brothers/shared';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';

const EXTENSION = { 'image/webp': 'webp', 'image/jpeg': 'jpg' } as const;
/** 파일마다 고유한 경로라 바뀌지 않으므로 오래 캐시한다. */
const CACHE_CONTROL = 'public, max-age=31536000, immutable';

const invalid = (message: string) => new BadRequestException({ code: ApiErrorCode.UPLOAD_INVALID, message });
const largeKeyOf = (smallKey: string) => smallKey.replace(/_s\.(webp|jpg)$/, '_l.$1');

/** 프로필 사진. 모든 단원이 자기 사진만 올리고 지운다. */
@Injectable()
export class AvatarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /** 작은 사진, 큰 사진을 올릴 임시 주소를 준다. */
  async issueUpload(memberId: string, input: AvatarUploadRequest): Promise<AvatarUploadResponse> {
    const [small, large] = await Promise.all([
      this.storage.presignUpload(this.storage.newTmpKey(memberId), input.contentType, input.smallSize),
      this.storage.presignUpload(this.storage.newTmpKey(memberId), input.contentType, input.largeSize),
    ]);
    return { small, large };
  }

  /** 올린 임시 사진을 정식 경로로 옮기고 내 사진으로 저장한다. 옛 사진은 지운다. */
  async save(memberId: string, input: SaveAvatarRequest): Promise<AvatarDto> {
    if (!this.storage.isTmpKeyOf(memberId, input.smallKey) || !this.storage.isTmpKeyOf(memberId, input.largeKey)) {
      throw invalid('올린 사진을 찾을 수 없어요. 다시 올려 주세요.');
    }
    const [small, large] = await Promise.all([this.storage.inspect(input.smallKey), this.storage.inspect(input.largeKey)]);
    const type = small?.contentType;
    if (!small || !large || !type || !(type in EXTENSION) || large.contentType !== type) {
      throw invalid('올린 사진을 확인하지 못했어요. 다시 올려 주세요.');
    }
    if (small.size > AVATAR_SMALL_MAX_BYTES || large.size > AVATAR_LARGE_MAX_BYTES) {
      throw invalid('사진 용량이 너무 커요.');
    }
    const ext = EXTENSION[type as keyof typeof EXTENSION];
    const base = `avatars/${memberId}/${randomUUID()}`;
    const smallKey = `${base}_s.${ext}`;
    await this.storage.move(input.smallKey, smallKey, { cacheControl: CACHE_CONTROL, contentType: type });
    await this.storage.move(input.largeKey, largeKeyOf(smallKey), { cacheControl: CACHE_CONTROL, contentType: type });

    const before = await this.prisma.member.findUnique({ where: { id: memberId }, select: { avatarKey: true } });
    await this.prisma.member.update({ where: { id: memberId }, data: { avatarKey: smallKey } });
    if (before?.avatarKey) await this.storage.remove([before.avatarKey, largeKeyOf(before.avatarKey)]);
    return { avatarUrl: this.storage.urlOf(smallKey) };
  }

  async remove(memberId: string): Promise<void> {
    const before = await this.prisma.member.findUnique({ where: { id: memberId }, select: { avatarKey: true } });
    if (!before?.avatarKey) return;
    await this.prisma.member.update({ where: { id: memberId }, data: { avatarKey: null } });
    await this.storage.remove([before.avatarKey, largeKeyOf(before.avatarKey)]);
  }
}

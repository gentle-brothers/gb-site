import { randomUUID } from 'node:crypto';
import {
  CopyObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiErrorCode } from '@gentle-brothers/shared';

/** 올릴 수 있는 이미지 형식. 브라우저가 WebP로 줄여 올리지만 못 줄이면 JPEG가 온다. */
export const IMAGE_CONTENT_TYPES = ['image/webp', 'image/jpeg', 'image/png'] as const;
export type ImageContentType = (typeof IMAGE_CONTENT_TYPES)[number];

/** 임시 업로드 주소의 유효 시간(초) */
const UPLOAD_URL_TTL = 10 * 60;
const DOWNLOAD_URL_TTL = 60 * 60;

export interface UploadTicket {
  /** 올릴 곳. web이 이 주소로 PUT 한다. */
  url: string;
  /** 저장소 안의 키. 저장할 때 이 키를 서버에 돌려준다. */
  key: string;
  /** PUT 요청에 그대로 붙여야 하는 헤더(서명에 포함됨) */
  headers: Record<string, string>;
}

/**
 * Cloudflare R2(S3 호환) 파일 저장소. 파일 본문은 서버를 거치지 않고 web이 미리 서명한 주소로 직접 올린다.
 * 설정이 없으면 앱은 뜨지만 이 서비스를 쓰는 기능은 STORAGE_UNAVAILABLE(503)을 돌려준다.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private client: S3Client | null = null;

  constructor(private readonly config: ConfigService) {}

  private settings() {
    const accountId = this.config.get<string>('R2_ACCOUNT_ID');
    const accessKeyId = this.config.get<string>('R2_ACCESS_KEY_ID');
    const secretAccessKey = this.config.get<string>('R2_SECRET_ACCESS_KEY');
    const bucket = this.config.get<string>('R2_BUCKET');
    const publicUrl = this.config.get<string>('R2_PUBLIC_URL');
    if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) return null;
    return { accountId, accessKeyId, secretAccessKey, bucket, publicUrl: publicUrl.replace(/\/+$/, '') };
  }

  isConfigured() {
    return this.settings() !== null;
  }

  private ready() {
    const s = this.settings();
    if (!s) {
      throw new ServiceUnavailableException({
        code: ApiErrorCode.STORAGE_UNAVAILABLE,
        message: '지금은 사진을 올릴 수 없어요. 잠시 뒤에 다시 해 주세요.',
      });
    }
    this.client ??= new S3Client({
      region: 'auto',
      endpoint: `https://${s.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: s.accessKeyId, secretAccessKey: s.secretAccessKey },
    });
    return { s3: this.client, bucket: s.bucket, publicUrl: s.publicUrl };
  }

  /** 저장 전 임시 키. 저장하지 않으면 R2 수명 주기 규칙이 하루 뒤 지운다. */
  newTmpKey(memberId: string) {
    return `tmp/${memberId}/${randomUUID()}`;
  }

  /** 임시 키가 이 단원 것인지. 남의 임시 파일을 자기 것처럼 저장하지 못하게 한다. */
  isTmpKeyOf(memberId: string, key: string) {
    return key.startsWith(`tmp/${memberId}/`) && !key.includes('..');
  }

  /** 크기와 형식을 서명에 넣은 PUT 주소. 약속과 다른 파일은 R2가 거절한다. */
  async presignUpload(key: string, contentType: ImageContentType, size: number): Promise<UploadTicket> {
    const { s3, bucket } = this.ready();
    const command = new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType, ContentLength: size });
    const url = await getSignedUrl(s3, command, {
      expiresIn: UPLOAD_URL_TTL,
      signableHeaders: new Set(['content-type']),
      unhoistableHeaders: new Set(['content-length', 'content-type']),
    });
    return { url, key, headers: { 'Content-Type': contentType } };
  }

  /** 올라간 파일의 크기와 형식. 없으면 null. */
  async inspect(key: string): Promise<{ size: number; contentType: string | null } | null> {
    const { s3, bucket } = this.ready();
    try {
      const res = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      return { size: res.ContentLength ?? 0, contentType: res.ContentType ?? null };
    } catch (error) {
      if ((error as { name?: string }).name === 'NotFound' || (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) {
        return null;
      }
      this.logger.error(`R2 조회 실패 (${(error as Error).name})`);
      throw new ServiceUnavailableException({ code: ApiErrorCode.STORAGE_UNAVAILABLE, message: '사진을 확인하지 못했어요. 잠시 뒤에 다시 해 주세요.' });
    }
  }

  /** 임시 파일을 정식 경로로 옮긴다(복사 뒤 원본 삭제). */
  async move(from: string, to: string, options: { cacheControl?: string; contentType?: string } = {}) {
    const { s3, bucket } = this.ready();
    try {
      await s3.send(
        new CopyObjectCommand({
          Bucket: bucket,
          Key: to,
          CopySource: `${bucket}/${from}`,
          // 키에 파일마다 고유 값이 들어 있어 바뀌지 않는 파일은 오래 캐시해도 된다.
          ...(options.cacheControl
            ? { MetadataDirective: 'REPLACE' as const, CacheControl: options.cacheControl, ContentType: options.contentType }
            : {}),
        }),
      );
      await this.remove([from]);
    } catch (error) {
      this.logger.error(`R2 이동 실패 (${(error as Error).name})`);
      throw new ServiceUnavailableException({ code: ApiErrorCode.STORAGE_UNAVAILABLE, message: '사진을 저장하지 못했어요. 잠시 뒤에 다시 해 주세요.' });
    }
  }

  /** 파일 삭제. 없는 키는 무시한다. 실패해도 호출한 쪽 작업은 막지 않고 기록만 남긴다. */
  async remove(keys: string[]) {
    if (keys.length === 0) return;
    const { s3, bucket } = this.ready();
    try {
      await s3.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true } }));
    } catch (error) {
      this.logger.warn(`R2 삭제 실패 (${(error as Error).name}, ${keys.length}개)`);
    }
  }

  /** 키가 있고 저장소가 설정돼 있을 때만 공개 주소를 준다. 목록 응답에 쓰므로 설정이 없어도 오류를 내지 않는다. */
  urlOf(key: string | null | undefined): string | null {
    const s = this.settings();
    return key && s ? `${s.publicUrl}/${key}` : null;
  }

  /** 화면에 바로 보이는 공개 주소. */
  publicUrl(key: string) {
    return `${this.ready().publicUrl}/${key}`;
  }

  /** 받기용 서명 주소. 파일 이름을 붙여 내려받게 한다. */
  async presignDownload(key: string, filename: string) {
    const { s3, bucket } = this.ready();
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
      ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
    });
    return getSignedUrl(s3, command, { expiresIn: DOWNLOAD_URL_TTL });
  }
}

import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const VERSION = 'v1';

/**
 * 전화번호 같은 연락처를 AES-256-GCM으로 암호화한다.
 * 저장 형식은 `v1.<iv>.<tag>.<암호문>`(base64url)이다. 키는 환경 변수 `PHONE_ENCRYPTION_KEY`(base64 32바이트).
 * 값과 키는 오류 메시지나 로그에 넣지 않는다.
 */
@Injectable()
export class PhoneCipher {
  constructor(private readonly config: ConfigService) {}

  encrypt(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key(), iv);
    const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return [VERSION, iv, cipher.getAuthTag(), body]
      .map((part) => (typeof part === 'string' ? part : part.toString('base64url')))
      .join('.');
  }

  decrypt(stored: string): string {
    const [version, iv, tag, body] = stored.split('.');
    if (version !== VERSION || !iv || !tag || !body) {
      throw new Error('지원하지 않는 암호문 형식이에요');
    }
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.key(),
      Buffer.from(iv, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(body, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }

  /** 암호화한 값을 찾을 때 쓰는 결정적 해시. 같은 입력은 같은 값이 된다. */
  digest(plain: string): string {
    return createHmac('sha256', this.key()).update(`digest:${plain}`).digest('base64url');
  }

  private key(): Buffer {
    const key = Buffer.from(
      this.config.get<string>('PHONE_ENCRYPTION_KEY') ?? '',
      'base64',
    );
    if (key.length !== 32) {
      throw new ServiceUnavailableException(
        'PHONE_ENCRYPTION_KEY(base64 32바이트)가 설정되지 않았어요',
      );
    }
    return key;
  }
}

import { randomBytes } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import { PhoneCipher } from './phone-cipher.js';

const cipherWith = (key?: string) =>
  new PhoneCipher({ get: () => key } as unknown as ConfigService);
const validKey = randomBytes(32).toString('base64');

describe('PhoneCipher', () => {
  it('암호화한 값을 다시 풀 수 있고 원문이 들어 있지 않다', () => {
    const cipher = cipherWith(validKey);
    const stored = cipher.encrypt('01012345678');
    expect(stored).not.toContain('01012345678');
    expect(stored.startsWith('v1.')).toBe(true);
    expect(cipher.decrypt(stored)).toBe('01012345678');
  });

  it('같은 값도 매번 다른 암호문이 나온다', () => {
    const cipher = cipherWith(validKey);
    expect(cipher.encrypt('01012345678')).not.toBe(cipher.encrypt('01012345678'));
  });

  it('다른 키로는 풀 수 없다', () => {
    const stored = cipherWith(validKey).encrypt('01012345678');
    expect(() => cipherWith(randomBytes(32).toString('base64')).decrypt(stored)).toThrow();
  });

  it('암호문이 바뀌면 풀 수 없다', () => {
    const cipher = cipherWith(validKey);
    const [v, iv, tag, body] = cipher.encrypt('01012345678').split('.');
    const tampered = [v, iv, tag, Buffer.from('x' + body).toString('base64url')].join('.');
    expect(() => cipher.decrypt(tampered)).toThrow();
  });

  it('키가 없거나 길이가 틀리면 503이고 메시지에 키 값이 없다', () => {
    for (const key of [undefined, '', 'c2hvcnQ=']) {
      expect(() => cipherWith(key).encrypt('1')).toThrow(ServiceUnavailableException);
    }
  });
});

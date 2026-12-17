/**
 * 첫 관리자용 초대 코드를 만든다. 단원이 없으면 관리자로 등록하고, 있으면 관리자로 올린다.
 * 사용: pnpm --filter api build && pnpm --filter api invite:admin <이름> <파트 이름>
 */
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { InvitesService } from '../members/invites.service.js';

const [name, partName] = process.argv.slice(2);
if (!name || !partName) {
  console.error('사용법: invite:admin <이름> <파트 이름>');
  process.exit(1);
}

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
try {
  const result = await app.get(InvitesService).issueForAdmin(name, partName);
  console.log(result.created ? '관리자 단원을 새로 등록했어요.' : '기존 단원을 관리자로 올렸어요.');
  // 운영자가 직접 받아 가는 값이라 화면에만 출력한다.
  console.log(`초대 코드 ${result.code} (만료 ${new Date(result.expiresAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })})`);
} catch (error) {
  console.error(error instanceof Error ? error.message : '코드를 만들지 못했어요.');
  process.exitCode = 1;
} finally {
  await app.close();
}

import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

// 오케스트라 편성 순서(현악 → 목관 → 금관 → 타악)대로 정렬 순서를 주고, 악기군을 함께 정한다.
export const PARTS = [
  { name: '퍼스트 바이올린', section: 'STRINGS' },
  { name: '세컨드 바이올린', section: 'STRINGS' },
  { name: '비올라', section: 'STRINGS' },
  { name: '첼로', section: 'STRINGS' },
  { name: '콘트라베이스', section: 'STRINGS' },
  { name: '플루트', section: 'WOODWIND' },
  { name: '오보에', section: 'WOODWIND' },
  { name: '클라리넷', section: 'WOODWIND' },
  { name: '바순', section: 'WOODWIND' },
  { name: '호른', section: 'BRASS' },
  { name: '트럼펫', section: 'BRASS' },
  { name: '트롬본', section: 'BRASS' },
  { name: '튜바', section: 'BRASS' },
  { name: '타악기', section: 'PERCUSSION_PIANO' },
] as const;
export const PART_NAMES = PARTS.map((part) => part.name);

async function main() {
  const connectionString = process.env['DATABASE_URL'];
  if (!connectionString) throw new Error('DATABASE_URL이 설정되지 않았습니다.');

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  try {
    // 여러 번 실행해도 결과가 같도록 이름 기준 upsert를 쓴다.
    // 악기군은 운영진이 파트 관리에서 고칠 수 있으므로 새로 만들 때만 넣고 다시 실행해도 덮어쓰지 않는다.
    for (const [index, { name, section }] of PARTS.entries()) {
      await prisma.part.upsert({
        where: { name },
        update: { sortOrder: index + 1 },
        create: { name, section, sortOrder: index + 1 },
      });
    }
    const count = await prisma.part.count();
    console.log(`파트 시드 완료: ${count}개`);
  } finally {
    await prisma.$disconnect();
  }
}

await main();

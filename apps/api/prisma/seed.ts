import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

// 오케스트라 편성 순서(현악 → 목관 → 금관 → 타악)대로 정렬 순서를 준다.
export const PART_NAMES = [
  '퍼스트 바이올린',
  '세컨드 바이올린',
  '비올라',
  '첼로',
  '콘트라베이스',
  '플루트',
  '오보에',
  '클라리넷',
  '바순',
  '호른',
  '트럼펫',
  '트롬본',
  '튜바',
  '타악기',
] as const;

async function main() {
  const connectionString = process.env['DATABASE_URL'];
  if (!connectionString) throw new Error('DATABASE_URL이 설정되지 않았습니다.');

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  try {
    // 여러 번 실행해도 결과가 같도록 이름 기준 upsert를 쓴다.
    for (const [index, name] of PART_NAMES.entries()) {
      await prisma.part.upsert({
        where: { name },
        update: { sortOrder: index + 1 },
        create: { name, sortOrder: index + 1 },
      });
    }
    const count = await prisma.part.count();
    console.log(`파트 시드 완료: ${count}개`);
  } finally {
    await prisma.$disconnect();
  }
}

await main();

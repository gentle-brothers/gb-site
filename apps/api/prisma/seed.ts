import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

// 오케스트라 편성 순서(현악 → 목관 → 금관 → 타악)대로 정렬 순서를 주고, 악기군을 함께 정한다.
export const PARTS = [
  { name: '퍼스트 바이올린', abbreviation: 'Vn1', section: 'STRINGS' },
  { name: '세컨드 바이올린', abbreviation: 'Vn2', section: 'STRINGS' },
  { name: '비올라', abbreviation: 'Va', section: 'STRINGS' },
  { name: '첼로', abbreviation: 'Vc', section: 'STRINGS' },
  { name: '콘트라베이스', abbreviation: 'Cb', section: 'STRINGS' },
  { name: '플루트', abbreviation: 'Fl', section: 'WOODWIND' },
  { name: '오보에', abbreviation: 'Ob', section: 'WOODWIND' },
  { name: '클라리넷', abbreviation: 'Cl', section: 'WOODWIND' },
  { name: '바순', abbreviation: 'Fg', section: 'WOODWIND' },
  { name: '호른', abbreviation: 'Hn', section: 'BRASS' },
  { name: '트럼펫', abbreviation: 'Tpt', section: 'BRASS' },
  { name: '트롬본', abbreviation: 'Tbn', section: 'BRASS' },
  { name: '튜바', abbreviation: 'Tuba', section: 'BRASS' },
  { name: '타악기', abbreviation: 'Perc', section: 'PERCUSSION_PIANO' },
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
    for (const [index, { name, section, abbreviation }] of PARTS.entries()) {
      await prisma.part.upsert({
        where: { name },
        update: { sortOrder: index + 1 },
        create: { name, section, abbreviation, sortOrder: index + 1 },
      });
    }
    const count = await prisma.part.count();
    console.log(`파트 시드 완료: ${count}개`);

    // 기본 출석 규칙은 한 건만 둔다. 이미 있으면(운영진이 고쳤을 수 있으므로) 건드리지 않는다.
    // 값은 스키마 기본값(지각 10분, 조퇴 종료 10분 전, 정단원 전환 3회, 점수 1.0/0.5/0.5/0.5)을 따른다.
    if ((await prisma.attendancePolicy.count()) === 0) await prisma.attendancePolicy.create({ data: {} });
    console.log(`기본 출석 규칙: ${await prisma.attendancePolicy.count()}건`);
  } finally {
    await prisma.$disconnect();
  }
}

await main();

import type { Prisma } from '../generated/prisma/client.js';

/**
 * 가입 병합과 되돌리기에서 같은 사람의 기기 구독을 다른 단원 행으로 옮긴다. 병합 트랜잭션에서 부른다.
 * ids를 주면 그 구독만 옮긴다. 옮긴 구독의 id를 돌려준다.
 */
export async function movePushSubscriptions(
  tx: Prisma.TransactionClient,
  from: string,
  to: string,
  ids?: string[],
): Promise<string[]> {
  const rows = await tx.pushSubscription.findMany({
    where: { memberId: from, ...(ids && { id: { in: ids } }) },
    select: { id: true },
  });
  if (rows.length === 0) return [];
  await tx.pushSubscription.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { memberId: to } });
  return rows.map((r) => r.id);
}

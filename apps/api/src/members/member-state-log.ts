import type { Prisma } from '../generated/prisma/client.js';

type State = Pick<Prisma.MemberGetPayload<object>, 'status' | 'memberType'>;

/** 상태나 신분이 바뀌었으면 이력을 남긴다. 같은 트랜잭션에서 부른다. */
export async function recordMemberState(
  tx: Prisma.TransactionClient,
  memberId: string,
  from: State,
  to: Partial<State>,
  changedById: string,
) {
  const next = { status: to.status ?? from.status, memberType: to.memberType ?? from.memberType };
  if (next.status === from.status && next.memberType === from.memberType) return;
  await tx.memberStateLog.create({
    data: {
      memberId,
      changedById,
      fromStatus: from.status,
      toStatus: next.status,
      fromMemberType: from.memberType,
      toMemberType: next.memberType,
    },
  });
}

/**
 * 그 시각의 상태와 신분. 그 뒤에 처음 바뀐 기록의 '바뀌기 전' 값이고, 바뀐 적이 없으면 지금 값이다.
 * logs는 오래된 순서다. 이력을 남기기 전에 바뀐 것은 알 수 없다.
 */
export function memberStateAt(
  logs: { fromStatus: State['status']; fromMemberType: State['memberType']; createdAt: Date }[],
  current: State,
  at: Date,
): State {
  const later = logs.find((log) => log.createdAt > at);
  return later ? { status: later.fromStatus, memberType: later.fromMemberType } : current;
}

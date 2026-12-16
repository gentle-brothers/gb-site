import * as shared from '@gentle-brothers/shared';
import * as prisma from '../generated/prisma/enums.js';

// Prisma enum과 @gentle-brothers/shared 값이 어긋나지 않는지 확인한다.
describe('Prisma enum과 shared 상수 일치', () => {
  const pairs = [
    ['MemberType', prisma.MemberType, shared.MemberType],
    ['Position', prisma.Position, shared.Position],
    ['Role', prisma.Role, shared.Role],
    ['MemberStatus', prisma.MemberStatus, shared.MemberStatus],
    ['AuthProvider', prisma.AuthProvider, shared.AuthProvider],
    ['EventType', prisma.EventType, shared.EventType],
    ['EventTargetScope', prisma.EventTargetScope, shared.EventTargetScope],
    ['VoteResponse', prisma.VoteResponse, shared.VoteResponse],
    ['AttendanceStatus', prisma.AttendanceStatus, shared.AttendanceStatus],
  ] as const;

  it.each(pairs)('%s', (_name, fromPrisma, fromShared) => {
    expect(Object.values(fromPrisma).sort()).toEqual(
      Object.values(fromShared).sort(),
    );
  });
});

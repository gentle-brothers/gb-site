import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  ApiErrorCode,
  AttendanceStatus,
  CHECK_IN_OPEN_BEFORE_MIN,
  CHECK_OUT_CLOSE_AFTER_MIN,
  distanceMeters,
  isEventTarget,
  memberWindow,
  recordsAttendance,
  type AttendanceDto,
  type AttendanceRequestInput,
  type CheckLocationInput,
} from '@gentle-brothers/shared';
import type { AuthUser } from '../common/current-user.decorator.js';
import { rehearsalOnly } from '../events/event-access.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  calculateApprovedRequest,
  calculateAttendance,
  type AttendanceWindow,
  type ScoringPolicy,
} from './calculate-attendance.js';

/** 점수가 승인 결과에 따라 정해지는 상태. 퇴장해도 다시 계산하지 않는다. */
const UNDECIDED_STATUSES: string[] = [AttendanceStatus.PENDING, AttendanceStatus.REJECTED];

type Row = Prisma.AttendanceGetPayload<object>;

const toDto = (row: Row, distanceM: number): AttendanceDto => ({
  eventId: row.eventId,
  checkInAt: row.checkInAt!.toISOString(),
  checkOutAt: row.checkOutAt?.toISOString() ?? null,
  status: row.status,
  score: row.score === null ? null : Number(row.score),
  distanceM,
});

const alreadyCheckedIn = () =>
  new ConflictException({ code: ApiErrorCode.ALREADY_CHECKED_IN, message: '이미 입장했어요' });

const alreadyCheckedOut = () =>
  new ConflictException({ code: ApiErrorCode.ALREADY_CHECKED_OUT, message: '이미 퇴장했어요' });

const markedAbsent = () =>
  new UnprocessableEntityException({
    code: ApiErrorCode.ATTENDANCE_MARKED_ABSENT,
    message: '운영진이 결석으로 처리했어요. 바꾸려면 운영진에게 알려 주세요',
  });

/** 퇴장 전 상태가 입장 시각으로 계산한 값(임시 출석 승인 값 포함)과 다르면 운영진이 고친 것이다. */
function decidedByStaff(
  window: AttendanceWindow,
  policy: ScoringPolicy,
  { status, checkInAt }: { status: string; checkInAt: Date | null },
) {
  return ![
    calculateAttendance(window, policy, checkInAt!, null).status,
    calculateApprovedRequest(window, policy, checkInAt!, null).status,
  ].includes(status as never);
}

/** 위치 기반 입장, 퇴장 (설계서 6장). 좌표는 거리를 재는 데만 쓰고 저장하거나 로그에 남기지 않는다. */
@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  async checkIn(user: AuthUser, eventId: string, location: CheckLocationInput): Promise<AttendanceDto> {
    const now = new Date();
    const { event, window, distanceM } = await this.verify(user, eventId, location, now, 0);
    const key = { eventId_memberId: { eventId, memberId: user.id } };
    const current = await this.prisma.attendance.findUnique({ where: key });
    if (current?.checkInAt) throw alreadyCheckedIn();
    if (current?.status === AttendanceStatus.ABSENT) throw markedAbsent();

    const data = {
      checkInAt: now,
      checkInDistanceM: distanceM,
      ...calculateAttendance(window, event.policy, now, null),
    };

    // 입장 시각 없이 먼저 만들어진 행은 채운다. 동시에 두 번 눌러도 한 번만 입장한다.
    if (current) {
      const { count } = await this.prisma.attendance.updateMany({
        where: { id: current.id, checkInAt: null },
        data,
      });
      if (count === 0) throw alreadyCheckedIn();
      return toDto({ ...current, ...data }, distanceM);
    }
    try {
      const row = await this.prisma.attendance.create({
        data: { eventId, memberId: user.id, ...data },
      });
      return toDto(row, distanceM);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw alreadyCheckedIn();
      }
      throw error;
    }
  }

  async checkOut(user: AuthUser, eventId: string, location: CheckLocationInput): Promise<AttendanceDto> {
    const now = new Date();
    const { event, window, distanceM } = await this.verify(
      user,
      eventId,
      location,
      now,
      CHECK_OUT_CLOSE_AFTER_MIN,
    );
    const current = await this.prisma.attendance.findUnique({
      where: { eventId_memberId: { eventId, memberId: user.id } },
    });
    if (!current?.checkInAt) {
      throw new UnprocessableEntityException({
        code: ApiErrorCode.NOT_CHECKED_IN,
        message: '입장한 기록이 없어요',
      });
    }
    if (current.checkOutAt) throw alreadyCheckedOut();

    const data = {
      checkOutAt: now,
      checkOutDistanceM: distanceM,
      // 운영진이 정한 상태는 퇴장을 눌러도 바꾸지 않는다.
      ...(UNDECIDED_STATUSES.includes(current.status) || decidedByStaff(window, event.policy, current)
        ? {}
        : calculateAttendance(window, event.policy, current.checkInAt, now)),
    };
    const { count } = await this.prisma.attendance.updateMany({
      where: { id: current.id, checkOutAt: null },
      data,
    });
    if (count === 0) throw alreadyCheckedOut();
    return toDto({ ...current, ...data }, distanceM);
  }

  /**
   * 임시 출석 (ATT-02). 위치를 뺀 검사는 입장과 같고, 승인 전까지 점수가 없다.
   * 신청 시각을 입장 시각으로 남긴다. 알림은 부른 쪽이 예약한 job으로 간다.
   */
  async request(user: AuthUser, eventId: string, { reason, memo }: AttendanceRequestInput): Promise<string> {
    const now = new Date();
    await this.verifyWindow(user, eventId, now, 0);
    const current = await this.prisma.attendance.findUnique({
      where: { eventId_memberId: { eventId, memberId: user.id } },
    });
    if (current?.checkInAt) throw alreadyCheckedIn();
    if (current?.status === AttendanceStatus.ABSENT) throw markedAbsent();

    const data = { checkInAt: now, status: AttendanceStatus.PENDING, score: null };
    const request = { reason, memo: memo || null };
    try {
      return await this.prisma.$transaction(async (tx) => {
        let attendanceId = current?.id;
        if (attendanceId) {
          const { count } = await tx.attendance.updateMany({ where: { id: attendanceId, checkInAt: null }, data });
          if (count === 0) throw alreadyCheckedIn();
        } else {
          attendanceId = (await tx.attendance.create({ data: { eventId, memberId: user.id, ...data } })).id;
        }
        return (await tx.attendanceRequest.create({ data: { attendanceId, ...request } })).id;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw alreadyCheckedIn();
      }
      throw error;
    }
  }

  /** 입장, 퇴장에 공통인 검사. 순서: 대상 단원 → 시간창 → 반경. 중복은 부른 쪽이 본다. */
  private async verify(
    user: AuthUser,
    eventId: string,
    location: CheckLocationInput,
    now: Date,
    closeAfterMin: number,
  ) {
    const { event, window } = await this.verifyWindow(user, eventId, now, closeAfterMin);
    const distanceM = Math.round(distanceMeters(event.venue, location));
    if (distanceM > event.venue.radiusM) {
      throw new UnprocessableEntityException({
        code: ApiErrorCode.ATTENDANCE_OUT_OF_RANGE,
        message: '모임 장소에서 너무 멀어요',
        details: { distanceM },
      });
    }
    return { event, window, distanceM };
  }

  /** 위치를 뺀 검사: 대상 단원 → 시간창 */
  private async verifyWindow(user: AuthUser, eventId: string, now: Date, closeAfterMin: number) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: {
        venue: { select: { lat: true, lng: true, radiusM: true } },
        policy: true,
        targetParts: { select: { partId: true } },
        segmentParts: { select: { partId: true, segment: true } },
      },
    });
    if (!event) throw new NotFoundException('일정을 찾을 수 없어요');
    if (rehearsalOnly(user) && event.type !== 'REHEARSAL') {
      throw new ForbiddenException({
        code: ApiErrorCode.MEMBER_NOT_REGULAR,
        message: '정단원이 되면 볼 수 있어요',
      });
    }

    if (!recordsAttendance(event)) {
      throw new ForbiddenException({
        code: ApiErrorCode.EVENT_NOT_TARGET,
        message: '입장을 받지 않는 일정이에요',
      });
    }

    const segment = (no: number) => ({
      partIds: event.segmentParts.filter((p) => p.segment === no).map((p) => p.partId),
    });
    const window = memberWindow(
      {
        startsAt: event.startsAt.toISOString(),
        endsAt: event.endsAt.toISOString(),
        split: event.secondStartsAt
          ? { secondStartsAt: event.secondStartsAt.toISOString(), first: segment(1), second: segment(2) }
          : null,
      },
      user.partId,
    );
    const target = { ...event, partIds: event.targetParts.map((t) => t.partId) };
    if (!isEventTarget(target, user) || !window) {
      throw new ForbiddenException({
        code: ApiErrorCode.EVENT_NOT_TARGET,
        message: '이 일정의 대상이 아니에요',
      });
    }

    // 여는 시각은 단원의 기준 시작, 닫는 시각은 일정 종료(퇴장은 그 뒤 여유를 둔다)가 기준이다.
    const opensAt = new Date(new Date(window.startsAt).getTime() - CHECK_IN_OPEN_BEFORE_MIN * 60_000);
    const closesAt = new Date(event.endsAt.getTime() + closeAfterMin * 60_000);
    if (now < opensAt || now > closesAt) {
      throw new UnprocessableEntityException({
        code: ApiErrorCode.ATTENDANCE_OUT_OF_WINDOW,
        message: now < opensAt ? '아직 입장할 수 있는 시간이 아니에요' : '입장, 퇴장할 수 있는 시간이 지났어요',
        details: { opensAt: opensAt.toISOString(), closesAt: closesAt.toISOString() },
      });
    }

    return { event, window };
  }
}

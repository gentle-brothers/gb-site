import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { ACCESS_COOKIE } from './../src/auth/auth.constants.js';
import { Prisma } from './../src/generated/prisma/client.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// DB 대신 메모리에 담는다. 가드, 검증, 오류 형식까지 실제 앱 그대로 확인한다.
const EVENT_ID = '0198f3a2-7b1c-7000-8000-000000000001';
const venue = { lat: 37.5665, lng: 126.978, radiusM: 500 };
const inside = { lat: 37.5667, lng: 126.978, accuracy: 20 };
const outside = { lat: 37.5765, lng: 126.978 };
const MIN = 60_000;

let member: Record<string, unknown>;
let event: Record<string, unknown>;
let rows: Record<string, unknown>[];

const setEvent = (over: object = {}) => {
  event = {
    id: EVENT_ID,
    type: 'REHEARSAL',
    targetScope: 'ALL',
    startsAt: new Date(Date.now() - 5 * MIN),
    endsAt: new Date(Date.now() + 120 * MIN),
    secondStartsAt: null,
    venue,
    policy: {
      lateAfterMin: 10,
      earlyLeaveBeforeMin: 10,
      scorePresent: new Prisma.Decimal('1.0'),
      scoreLate: new Prisma.Decimal('0.5'),
      scoreEarlyLeave: new Prisma.Decimal('0.5'),
      scoreLateAndEarly: new Prisma.Decimal('0.5'),
    },
    targetParts: [],
    segmentParts: [],
    ...over,
  };
};

const prisma = {
  member: { findUnique: async () => member, findFirst: async () => null },
  event: { findUnique: async () => event },
  attendance: {
    findUnique: async () => rows[0] ?? null,
    create: async ({ data }: { data: object }) => {
      const row = { id: 'a1', checkOutAt: null, ...data };
      rows.push(row);
      return row;
    },
    updateMany: async ({ data }: { data: object }) => {
      Object.assign(rows[0]!, data);
      return { count: 1 };
    },
  },
};

describe('출석 입장/퇴장 (e2e)', () => {
  let app: INestApplication<App>;
  let cookie: string;

  beforeAll(async () => {
    process.env['JWT_ACCESS_SECRET'] ??= 'e2e-secret-e2e-secret-e2e-secret-00';
    process.env['WEB_ORIGIN'] ??= 'http://localhost:5173';
    process.env['DATABASE_URL'] ??= 'postgresql://u:p@127.0.0.1:1/x';
    const fixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = fixture.createNestApplication();
    app.use(cookieParser());
    await app.init();
    const token = await fixture.get(JwtService, { strict: false }).signAsync({ sub: 'm1', role: 'MEMBER' });
    cookie = `${ACCESS_COOKIE}=${token}`;
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    member = {
      id: 'm1', role: 'MEMBER', status: 'ACTIVE', memberType: 'REGULAR', partId: 'flute',
      isPartLeader: false, position: 'TUTTI', mergedIntoId: null,
    };
    rows = [];
    setEvent();
  });

  const post = (path: 'check-in' | 'check-out', body: object = inside) =>
    request(app.getHttpServer()).post(`/events/${EVENT_ID}/${path}`).set('Cookie', cookie).send(body);

  it('반경 안에서 입장하면 기록이 생기고, 좌표는 저장하지 않는다', async () => {
    const res = await post('check-in').expect(200);
    expect(res.body).toMatchObject({ status: 'EARLY_LEAVE', checkOutAt: null, distanceM: 22 });
    expect(rows).toHaveLength(1);
    expect(Object.keys(rows[0]!)).not.toEqual(expect.arrayContaining(['lat']));
    expect(JSON.stringify(rows[0])).not.toContain('126.978');
  });

  it('반경 밖이면 거리와 함께 422', async () => {
    const res = await post('check-in', outside).expect(422);
    expect(res.body).toMatchObject({ code: 'ATTENDANCE_OUT_OF_RANGE', details: { distanceM: 1112 } });
    expect(rows).toHaveLength(0);
  });

  it('두 번 입장하면 409', async () => {
    await post('check-in').expect(200);
    const res = await post('check-in').expect(409);
    expect(res.body.code).toBe('ALREADY_CHECKED_IN');
  });

  it('퇴장: 입장 전이면 422, 입장 뒤 점수를 다시 계산하고, 두 번은 409', async () => {
    expect((await post('check-out').expect(422)).body.code).toBe('NOT_CHECKED_IN');
    setEvent({ startsAt: new Date(Date.now() - 5 * MIN), endsAt: new Date(Date.now() + 5 * MIN) });
    await post('check-in').expect(200);
    const res = await post('check-out').expect(200);
    expect(res.body).toMatchObject({ status: 'PRESENT', score: 1 });
    expect((await post('check-out').expect(409)).body.code).toBe('ALREADY_CHECKED_OUT');
  });

  it('승인 대기 중인 기록은 퇴장해도 상태를 바꾸지 않는다', async () => {
    rows = [{ id: 'a1', eventId: EVENT_ID, checkInAt: new Date(), checkOutAt: null, status: 'PENDING', score: null }];
    const res = await post('check-out').expect(200);
    expect(res.body).toMatchObject({ status: 'PENDING', score: null });
  });

  it('입장은 시작 30분 전부터 종료까지만 된다', async () => {
    setEvent({ startsAt: new Date(Date.now() + 31 * MIN) });
    expect((await post('check-in').expect(422)).body.code).toBe('ATTENDANCE_OUT_OF_WINDOW');
    setEvent({ startsAt: new Date(Date.now() - 120 * MIN), endsAt: new Date(Date.now() - 1000) });
    expect((await post('check-in').expect(422)).body.code).toBe('ATTENDANCE_OUT_OF_WINDOW');
    setEvent({ startsAt: new Date(Date.now() + 29 * MIN) });
    await post('check-in').expect(200);
  });

  it('퇴장은 종료 30분 뒤까지 되고 출석으로 남는다', async () => {
    const ended = (minutes: number) =>
      setEvent({ startsAt: new Date(Date.now() - 180 * MIN), endsAt: new Date(Date.now() - minutes * MIN) });
    rows = [{ id: 'a1', eventId: EVENT_ID, checkInAt: new Date(Date.now() - 180 * MIN), checkOutAt: null, status: 'EARLY_LEAVE' }];
    ended(31);
    expect((await post('check-out').expect(422)).body.code).toBe('ATTENDANCE_OUT_OF_WINDOW');
    ended(29);
    expect((await post('check-out').expect(200)).body.status).toBe('PRESENT');
  });

  it('2부부터인 단원은 2부 시작 30분 전부터 열린다', async () => {
    setEvent({
      secondStartsAt: new Date(Date.now() + 60 * MIN),
      segmentParts: [{ segment: 1, partId: 'cello' }],
    });
    expect((await post('check-in').expect(422)).body.code).toBe('ATTENDANCE_OUT_OF_WINDOW');
  });

  it('대상이 아니면 403, 시간과 반경보다 먼저 본다', async () => {
    setEvent({ targetScope: 'PARTS', targetParts: [{ partId: 'cello' }], startsAt: new Date(Date.now() + 999 * MIN) });
    expect((await post('check-in', outside).expect(403)).body.code).toBe('EVENT_NOT_TARGET');
  });

  it('신입은 연습만 입장한다', async () => {
    member['memberType'] = 'NEW';
    await post('check-in').expect(200);
    rows = [];
    setEvent({ type: 'CONCERT' });
    expect((await post('check-in').expect(403)).body.code).toBe('MEMBER_NOT_REGULAR');
  });

  it('좌표가 잘못되면 400이고 응답에 값을 되돌려주지 않는다', async () => {
    const res = await post('check-in', { lat: 137.123456, lng: 126.978 }).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(JSON.stringify(res.body)).not.toContain('137.123456');
  });

  it('로그인하지 않으면 401', async () => {
    await request(app.getHttpServer()).post(`/events/${EVENT_ID}/check-in`).send(inside).expect(401);
  });
});

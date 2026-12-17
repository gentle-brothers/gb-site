import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    process.env['JWT_ACCESS_SECRET'] ??= 'e2e-secret-e2e-secret-e2e-secret-00';
    process.env['WEB_ORIGIN'] ??= 'http://localhost:5173';
    process.env['DATABASE_URL'] ??= 'postgresql://u:p@127.0.0.1:1/x';
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(cookieParser());
    await app.init();
  });

  it('/ (GET) 로그인 없이는 401', () => {
    return request(app.getHttpServer()).get('/').expect(401);
  });

  it('/auth/me (GET) 로그인 없이는 401', () => {
    return request(app.getHttpServer()).get('/auth/me').expect(401);
  });

  it('/internal/jobs/run (POST) 비밀 헤더가 없거나 틀리면 401', async () => {
    process.env['INTERNAL_JOB_SECRET'] = 'e2e-internal-secret-e2e-internal-secret';
    await request(app.getHttpServer()).post('/internal/jobs/run').expect(401);
    await request(app.getHttpServer()).post('/internal/jobs/run').set('X-Internal-Secret', 'wrong').expect(401);
  });

  afterEach(async () => {
    await app.close();
  });
});

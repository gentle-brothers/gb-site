import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(cookieParser());
  // 배포 후 상태 확인 경로(/health)만 버전 접두사 없이 둔다.
  app.setGlobalPrefix('api/v1', { exclude: ['health'] });
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();

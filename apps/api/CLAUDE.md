# apps/api (백엔드)

NestJS 12 (ESM) + Prisma 7 + PostgreSQL(Neon). Cloud Run에 Docker 이미지로 배포하며, 요청이 없으면 인스턴스가 0으로 줄어든다.

## 명령어

- 개발 서버: `pnpm start:dev`
- 로컬 예약 알림 실행: `pnpm jobs:dev` (api 서버를 켠 채 따로 실행)
- 빌드: `pnpm build` / 린트: `pnpm lint` (oxlint) / 테스트: `pnpm test` (Vitest)
- 마이그레이션 생성: `pnpm prisma migrate dev --name <설명>`
- 마이그레이션 적용(배포): `pnpm prisma migrate deploy`
- 클라이언트 생성: `pnpm prisma generate` (출력 위치 `src/generated/prisma`, git 제외. 설정은 `prisma.config.ts`)

## 모듈 구조

```
src/
├─ main.ts
├─ app.module.ts
├─ prisma/          # PrismaService (전역 모듈)
├─ auth/            # 카카오, 구글 OAuth, 세션/JWT, 권한 가드
├─ members/         # 단원, 파트, 신분, 직책
├─ events/          # 모임 일정, 장소, 참석 투표
├─ posts/           # 공지, 소식(글, 대상 파트, 읽음, 반응, 댓글)
├─ attendance/      # 입장/퇴장, 점수 계산, 임시 출석, 수정 이력
├─ notifications/   # 웹 푸시 구독, 알림 작업 큐
├─ scores/          # 악보 (Cloudflare R2)
└─ common/          # 필터, 인터셉터, 데코레이터
```

- 컨트롤러는 요청 검증과 응답만, 비즈니스 규칙은 서비스에 둔다.
- 다른 모듈의 Prisma 모델을 직접 수정하지 않고 그 모듈의 서비스를 통해 바꾼다.
- 요청 DTO는 zod 스키마(가능하면 `@gentle-brothers/shared`)로 검증한다. NestJS 12의 Standard Schema 지원(`@Body({ schema })`)을 쓴다.

## 데이터베이스 규칙

- 스키마 변경은 반드시 Prisma 마이그레이션으로 한다. DB에서 직접 테이블을 바꾸지 않는다.
- 이미 `main`에 합쳐진 마이그레이션 파일은 수정하지 않고 새 마이그레이션을 만든다.
- 점수는 `Decimal(3,1)`로 저장한다(예: 1.0, 0.5). 부동소수점(float)을 쓰지 않는다.
- 시간은 DB에 UTC(`timestamptz`)로 저장하고, 응답과 화면 표시만 Asia/Seoul로 변환한다.
- 전화번호는 암호화해서 저장하고, 운영진 이상 권한의 API에서만 복호화해 내려준다.
- 단원은 삭제하지 않고 상태를 탈단으로 바꾼다(출석 기록 보존).

## 권한

- 권한: MEMBER, STAFF, ADMIN 순으로 높아지고, 별도 플래그 `isPartLeader`가 있다.
- 모든 엔드포인트에 가드로 권한을 명시한다. 기본은 로그인 필수.
- 파트장은 자기 파트의 임시 출석 신청만 승인/반려할 수 있다.
- 운영진은 모든 단원의 출석 상태를 수정할 수 있고, 수정할 때마다 `attendance_log`에 남긴다.

## 출석 규칙

- 입장/퇴장 시 서버가 단원 좌표와 장소 좌표의 거리를 계산(하버사인)해 `venue.radius`(기본 500m) 안인지 판정한다. 측정 거리를 기록한다.
- 버튼 허용 시간: 입장은 시작 30분 전 ~ 종료 시각, 퇴장은 종료 30분 뒤까지.
- 점수와 기준은 하드코딩하지 않고 `attendance_policy`에서 읽는다. 기본값:
  - 출석 1.0: 시작 + 지각 기준(분) 이내 입장, 종료 N분 전(기본 10분) 이후 퇴장
  - 지각 0.5, 조퇴 0.5, 지각+조퇴 0.5
  - 결석: 점수 없음(집계 제외)
- 퇴장 미기록은 운영진이 보정하기 전까지 조퇴로 계산한다.
- 상태가 바뀌면 점수를 다시 계산한다. 점수 계산은 순수 함수로 분리하고 단위 테스트를 둔다.
- 임시 출석 신청 알림은 해당 파트의 파트장에게만 보낸다.

## 알림과 스케줄

- Cloud Run은 요청이 없으면 꺼지므로 `@nestjs/schedule` 같은 프로세스 내 cron에 의존하지 않는다.
- 예약 알림은 `notification_job` 테이블에 쌓고, 외부 스케줄러(Cloud Scheduler)가 호출하는 내부 엔드포인트(`POST /internal/jobs/run`)가 처리한다. 이 엔드포인트는 공유 비밀 헤더로 보호한다.
- 작업은 여러 번 실행돼도 결과가 같도록(멱등) 만든다.

## 로깅과 오류

- 로그에 개인정보(전화번호, 카카오톡 ID, 좌표 원본)를 남기지 않는다.
- 처리되지 않은 예외는 전역 필터에서 잡아 모니터링 도구(Sentry 등)로 보내고, 사용자에게는 일반 오류 메시지만 준다.

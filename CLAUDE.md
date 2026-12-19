# 오케스트라 동호회 관리 웹앱

단원 70~80명 규모 아마추어 오케스트라의 모임 일정, 위치 기반 출석, 악보 저장소, 운영 관리를 하는 모바일 우선 웹앱(PWA)이다. 카카오톡 공지방과 구글 시트를 대체하는 것이 목표다.

## 문서

작업 전에 관련 문서를 먼저 읽는다. 문서와 코드가 다르면 문서를 먼저 고치는 PR을 올리거나 사용자에게 확인한다.

- `docs/product-spec.md`: 기획서. 사용자, 기능, 정책(출석 점수, 승인, 알림, 개인정보), 화면 ID 목록
- `docs/technical-design.md`: 설계서. 아키텍처, 데이터 모델, API 규칙, 인증, 출석 판정, 알림, 배포
- `docs/design-guide.md`: 디자인 가이드. 톤, 색·글꼴 토큰, 레이아웃, 컴포넌트, 문구 규칙
- `docs/github-guide.md`: 이슈, 라벨, 마일스톤, 브랜치 운영 방법
- `docs/adr/`: 큰 결정 기록

## 구조

- `apps/web`: React + Vite + TypeScript PWA. 자세한 규칙은 `apps/web/CLAUDE.md`
- `apps/api`: NestJS 12 (ESM) + Prisma 7 + PostgreSQL. 자세한 규칙은 `apps/api/CLAUDE.md`
- `packages/shared`: web과 api가 함께 쓰는 타입, enum, zod 스키마 (`@gentle-brothers/shared`)

## 명령어 (루트에서 실행)

- 설치: `pnpm install` (postinstall에서 `packages/shared`가 자동 빌드됨. shared를 고친 뒤에는 `pnpm build:shared`)
- 개발 서버: `pnpm dev:web`, `pnpm dev:api`
- 빌드 / 린트 / 테스트: `pnpm build`, `pnpm lint`, `pnpm test`
- 특정 앱만: `pnpm --filter web <script>`, `pnpm --filter api <script>`

## 공통 규칙

- Node 26 LTS, pnpm만 사용한다. npm이나 yarn으로 설치하지 않는다.
- 패키지를 추가할 때는 해당 앱 폴더에 `pnpm --filter <app> add`로 추가한다. 루트에는 개발 도구만 둔다.
- web과 api가 모두 쓰는 타입이나 enum(출석 상태, 직책, 권한 등)은 `packages/shared`에 정의하고 양쪽에서 import한다. 같은 정의를 두 곳에 복사하지 않는다.
- 비밀 값(DB URL, OAuth 키, VAPID 키)은 `.env`에만 둔다. `.env`는 커밋하지 않고, 새 변수를 추가하면 `.env.example`도 갱신한다.
- 사용자에게 보이는 문구는 한국어, 코드와 식별자는 영어로 쓴다.
- 개인정보(전화번호, 카카오톡 ID)는 로그, 에러 메시지, 내보내기 파일에 넣지 않는다.

## 도메인 용어

| 한국어 | 코드 |
| --- | --- |
| 단원 | member |
| 파트 | part |
| 신분(신입/정단원) | memberType (NEW / REGULAR) |
| 직책(악장/수석/부수석/단원) | position (CONCERTMASTER / PRINCIPAL / ASSISTANT_PRINCIPAL / TUTTI) |
| 파트장 여부 | isPartLeader |
| 앱 권한(단원/운영진/관리자) | role (MEMBER / STAFF / ADMIN) |
| 모임 일정 | event |
| 장소 | venue |
| 참석 투표 | vote (ATTEND / ABSENT / UNDECIDED) |
| 출석 | attendance |
| 임시 출석 신청 | attendanceRequest |
| 출석 규칙 | attendancePolicy |
| 악보 | score |
| 공지 / 소식 | post (kind: NOTICE / NEWS) |
| 읽음 기록 | postRead |

## 작업 방식

- 이슈와 일정은 GitHub Issues + Projects로 관리한다. 작업 브랜치는 `feat/<이슈번호>-<요약>`, `fix/<이슈번호>-<요약>` 형식을 쓴다.
- 커밋 메시지는 Conventional Commits(`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`)를 따르고 본문은 한국어로 써도 된다.
- `main`에 직접 푸시하지 않고 PR로 합친다. PR 본문에 관련 이슈(`Closes #12`)를 적는다.
- 기능을 바꾸면 관련 테스트를 함께 추가하거나 고친다.
- 큰 설계 결정(라이브러리 교체, 테이블 구조 변경)은 `docs/adr/`에 짧게 기록한다.

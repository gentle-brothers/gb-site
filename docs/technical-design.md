# 설계서

[기획서](./product-spec.md)의 기능을 어떻게 만드는지 정리한다. 여기서 바뀌는 큰 결정은 `docs/adr/`에 따로 남긴다.

- 상태: 초안 (2026-12-15)

## 1. 아키텍처

```mermaid
flowchart LR
  U[단원 휴대폰 PWA] -->|HTTPS| W[apps/web 정적 호스팅]
  U -->|/api| A[apps/api Cloud Run]
  A --> DB[(Neon PostgreSQL)]
  A --> R2[(Cloudflare R2 악보)]
  A -->|Web Push| U
  S[Cloud Scheduler 1분마다] -->|POST /internal/jobs/run| A
  A --> M[Sentry → Slack #alerts]
```

| 구성 | 선택 | 이유 |
| --- | --- | --- |
| 프론트 | React + Vite PWA, 정적 호스팅(Cloudflare Pages 등) | 앱 설치 없이 홈 화면 추가, 웹 푸시 |
| 백엔드 | NestJS 12 ESM, Cloud Run | 요청 없으면 0대, 무료 한도 안에서 운영 |
| DB | Neon PostgreSQL + Prisma 7 | 1주 미사용에도 정지되지 않음, 브랜치로 dev/운영 분리 |
| 파일 | Cloudflare R2 | 다운로드 비용 없음 |
| 예약 작업 | Cloud Scheduler → 내부 API | Cloud Run에서는 프로세스 내 cron이 돌지 않음 |

### 도메인

로그인 쿠키를 안전하게 쓰려면 web과 api가 같은 사이트여야 한다. `app.<도메인>`(web)과 `api.<도메인>`(api)처럼 같은 상위 도메인을 쓰거나, web 호스팅에서 `/api`를 api로 프록시한다. 도메인이 정해지면 ADR로 남긴다.

## 2. 환경

| 환경 | web | api | Neon 브랜치 | 마이그레이션 |
| --- | --- | --- | --- | --- |
| 로컬 | `pnpm dev:web` (5173) | `pnpm dev:api` (3000) | `dev` | `prisma migrate dev` |
| 운영 | 정적 호스팅 | Cloud Run | `main` | CI/CD에서 `prisma migrate deploy` 후 배포 |

- 운영 접속 정보는 GitHub Actions 시크릿과 Cloud Run 환경 변수에만 둔다.
- 앱은 pooled URL, 마이그레이션은 direct URL을 쓴다.

## 3. 데이터 모델

```mermaid
erDiagram
  Part ||--o{ Member : has
  Member ||--o{ AuthAccount : logs_in_with
  Member ||--o{ Vote : casts
  Member ||--o{ Attendance : has
  Venue ||--o{ Event : hosts
  Member ||--o{ Event : creates
  PartGroup }o--o{ Part : contains
  Event ||--o{ EventTargetPart : targets
  Part ||--o{ EventTargetPart : targeted_by
  AttendancePolicy ||--o{ Event : applies_to
  Event ||--o{ Vote : has
  Event ||--o{ Attendance : has
  Attendance ||--o| AttendanceRequest : may_have
  Attendance ||--o{ AttendanceLog : changes
  Member ||--o{ PushSubscription : has
  Member ||--o{ Post : writes
  Post ||--o{ PostTargetPart : targets
  Part ||--o{ PostTargetPart : targeted_by
  Post ||--o{ PostRead : read_by
  Post ||--o{ PostReaction : has
  Post ||--o{ PostComment : has
  Post ||--o{ PostImage : has
  Member ||--o| NotificationPreference : sets
```

| 모델 | 주요 필드 | 비고 |
| --- | --- | --- |
| Part | name, sortOrder, isActive | 시드로 생성하고 운영진이 파트 관리(ST-10)에서 추가, 수정, 공개/비공개. 비공개(isActive=false) 파트는 파트 선택지에 나오지 않는다. 소속 단원이 탈단까지 한 명도 없을 때만 `DELETE /parts/:id`로 삭제하고, 있으면 409 `PART_IN_USE`(`details.memberCount`) |
| PartGroup | name, sortOrder, parts(다대다, 연결 테이블 `part_group_part`) | 운영진이 만드는 사용자 정의 묶음만 저장한다. 기본 묶음(현악, 목관, 금관, 퍼커션·피아노, 지휘)은 `Part.section`으로 보여 주므로 시드하지 않는다 |
| Member | name, partId, joinedYear, memberType, position, isPartLeader, role, status, kakaoTalkId, phoneEncrypted, promotionSuggestedAt, promotionDeferredAt, appliedAt, privacyConsentedAt, mergedIntoId, rejectReason, rejectedAt | status: ACTIVE, ON_LEAVE, LEFT. 삭제하지 않음. joinedYear는 입단년도(기수 필드는 쓰지 않음). appliedAt, mergedIntoId, rejectReason, rejectedAt은 지난 가입 신청 이력 |
| LegacyAttendance | memberId, date, createdBy | 앱 도입 전 과거 출석 날짜. (memberId, date) 유니크. 점수 없음, 통계 제외. 신입의 정단원 조건 횟수에는 더한다 |
| LegacyYearScore | memberId, year, score | 앱 도입 전 연도별 점수(선택 입력, 참고용). (memberId, year) 유니크, Decimal(4,1). 통계와 순위 계산에는 쓰지 않는다 |
| MemberApprovalLog | memberId, action(APPROVE, MERGE, REJECT, UNDO), actorId, mergedIntoId, replacedAuthAccount, reason, createdAt | 가입 처리와 되돌림 이력. 되돌릴 때 필요한 값(옮긴 로그인 수단, 교체된 연결)을 함께 둔다 |
| AuthAccount | provider, providerUserId, memberId | (provider, providerUserId) 유니크 |
| Venue | name, address, lat, lng, radiusM (기본 500), isActive | 일정에 쓰인 장소는 삭제하지 않고 isActive=false로 숨긴다. lat, lng는 반경 판정용이라 Float |
| AttendancePolicy | lateAfterMin(기본 10), earlyLeaveBeforeMin(기본 10), promotionAttendCount(기본 3), scorePresent(1.0), scoreLate(0.5), scoreEarlyLeave(0.5), scoreLateAndEarly(0.5), effectiveFrom | 점수는 Decimal(3,1). 시드로 기본 규칙 1건을 만든다(이미 있으면 건드리지 않음). 일정은 만들 때 적용된 규칙(policyId)을 가리킨다 |
| Event | title, type(REHEARSAL, CONCERT, MT, ETC), targetScope(ALL, PARTS), startsAt, endsAt, venueId, policyId, memo, concertId, runThrough, secondStartsAt, secondRunThrough, createdById | 출석 기록이 없는 일정만 삭제한다. 장소는 필수(모든 일정이 위치 기반 출석을 쓴다) |
| EventTargetPart | eventId, partId | targetScope=PARTS일 때 대상 파트. 파트 묶음을 고르면 저장할 때 개별 파트로 펼친다 |
| Vote | eventId, memberId, response, respondedAt | (eventId, memberId) 유니크 |
| Attendance | eventId, memberId, checkInAt, checkOutAt, checkInDistanceM, checkOutDistanceM, status, score, createdAt | (eventId, memberId) 유니크. 점수는 결석, 대기, 반려이면 비어 있다 |
| AttendanceRequest | attendanceId, reason, memo, decision, decidedById, decidedAt | 출석 한 건에 한 번(attendanceId 유니크). decision이 비어 있으면 승인 대기. 사유는 LOCATION_UNAVAILABLE, PERMISSION_DENIED, OTHER |
| AttendanceLog | attendanceId, changedById, from/toStatus, from/toCheckInAt, from/toCheckOutAt, reason, createdAt | 모든 수정 기록. 새로 만든 기록은 from 값이 비어 있다 |
| PushSubscription | memberId, endpoint, p256dh, auth, userAgent | endpoint 유니크 |
| NotificationJob | type, runAt, payload, dedupeKey, eventId, status, attempts, lockedAt, finishedAt, lastError | 예약 알림 큐. dedupeKey 유니크(같은 알림을 두 번 예약하지 않는다). 일정을 지우면 그 일정의 작업도 지워진다. status: PENDING, PROCESSING, DONE, FAILED, CANCELED |
| MemberStateLog | memberId, from/toStatus, from/toMemberType, changedById, createdAt | 상태와 신분 변경 이력. 지난 모임의 대상이었는지 판단한다 |
| Concert | name, date, isCurrent | 준비 중인 공연(isCurrent)은 부분 유니크 인덱스로 한 건. 삭제 API 없음 |
| Piece | concertId, title, composer, half, sortOrder | half는 1부(1), 2부(2). 더 나뉘게 되면 구조를 바꾼다. 일정에서 고른 곡은 삭제하지 않는다(409 `PIECE_IN_USE`) |
| EventPiece | eventId, pieceId, segment | 곡을 골라 연습하는 일정의 연습곡. segment는 1부(1), 2부(2)이고 나누지 않은 연습은 1. 런쓰루(`runThrough`, 2부는 `secondRunThrough`)는 곡을 저장하지 않는다 |
| EventSegmentPart | eventId, segment, partId | 1부·2부로 나눈 연습에서 그 부의 참석 파트. 행이 없으면 대상 전체 |
| Post | kind(NOTICE, NEWS), title(소식은 비어 있을 수 있음), body, authorId, targetScope(ALL, PARTS), notifiedAt, editedAt, createdAt | 공지와 소식을 한 표에 둔다. 읽음 기록은 kind=NOTICE일 때만 쓴다. 글을 지우면 아래 연결 표 행도 함께 지운다 |
| PostTargetPart | postId, partId | targetScope=PARTS일 때 대상 파트. 파트 묶음은 저장할 때 개별 파트로 펼친다(EventTargetPart와 같음) |
| PostRead | postId, memberId, readAt | (postId, memberId) 유니크. 처음 읽은 시각만 남긴다. 작성자와 대상이 아닌 사람은 만들지 않는다 |
| PostReaction | postId, memberId, emoji | (postId, memberId, emoji) 유니크. emoji 열에는 shared `POST_REACTIONS`의 키(LIKE, HEART, LAUGH, CLAP, PRAY)를 저장하고 화면에서 이모지로 바꿔 보인다 |
| PostComment | postId, authorId, body, createdAt | body 500자 이하. 대댓글, 수정 없음 |
| PostImage | postId, objectKey, thumbKey, width, height, position | R2 객체 키(본 이미지, 썸네일). 가로·세로는 화면 자리를 먼저 잡아 레이아웃이 흔들리지 않게 한다. 글당 최대 20장 |
| NotificationPreference | memberId(PK), notice(기본 true), news(기본 true) | 기기별 푸시 구독(PushSubscription)과 별개인 사람 단위 설정. 행이 없으면 둘 다 켜짐 |
| Score | M5에서 추가 | |

- 시간은 모두 `timestamptz`(UTC)로 저장하고 화면에서 Asia/Seoul로 바꾼다.
- enum 값은 `@gentle-brothers/shared`와 같게 유지한다.

## 4. API 규칙

- REST, 경로는 `/api/v1/<자원>` (예: `/api/v1/events/:id/votes`)
- 요청 검증: zod 스키마(`@gentle-brothers/shared`) + NestJS 12 `@Body({ schema })`
- 성공 응답은 자원 그대로, 목록은 `{ items, nextCursor }` (커서 페이징)
- 오류 응답 형식

```json
{ "code": "ATTENDANCE_OUT_OF_RANGE", "message": "모임 장소에서 너무 멀어요", "details": { "distanceM": 820 } }
```

| HTTP | 언제 |
| --- | --- |
| 400 | 검증 실패 |
| 401 | 로그인 필요 |
| 403 | 권한 없음 |
| 404 | 없음 |
| 409 | 중복(이미 입장함 등) |
| 422 | 규칙 위반(시간 밖, 반경 밖) |

### 4.1 뒤풀이

- `after_party`(일정당 하나: 시작 시각, 장소 이름·주소·좌표), `after_party_response`(일정·단원 유니크, `attending`, `respondedAt`이 명단 순서). 일정이나 뒤풀이를 지우면 함께 지워진다.
- `after_party.chat_url`(채팅방 링크: open.kakao.com 또는 invite.kakao.com), `after_party_chat_click`(일정·단원 유니크, 처음 누른 시각). 링크는 상세 응답에서 참석 응답자와 일정 담당에게만 내려준다.
- 알림: `AFTER_PARTY_START`(뒤풀이 시작 시각 예약, 보내는 시점에 링크와 참석자를 다시 조회), `AFTER_PARTY_CHAT_NUDGE`(담당자 직접 발송). 푸시 payload의 `chatUrl`은 service worker가 `https://open.kakao.com/`, `https://invite.kakao.com/`일 때만 앱 밖으로 열고, 누름 기록을 남긴 뒤 열지 못하면 일정 화면을 연다.
- `POST /events/:id/after-party/chat-click`, `POST /events/:id/after-party/chat-nudge`.
- 일정 저장의 `afterParty`(null이면 없앰), `PUT /events/:id/after-party/me`, `POST /events/:id/after-party/nudge`(`AFTER_PARTY_NUDGE`, 1시간 제한).

### 4.2 공지와 소식 (M7, #99)

- 기획은 product-spec 4.7. 모듈은 `apps/api/src/posts/`.
- 목록과 상세는 `visibleTo(member)` 한 곳에서 거른다: 운영진 이상은 전부, 그 밖은 `targetScope=ALL`이거나 내 파트가 `PostTargetPart`에 있는 글. 대상이 아닌 글의 상세는 404로 응답해 글이 있다는 사실도 알리지 않는다.
- 신입도 쓰므로 `@AllowNewMember()`를 컨트롤러에 붙인다(`/push/preferences`도 알림 이슈에서 같게 한다).
- 글의 대상으로 쓰인 파트는 파트 삭제를 막는다(409 `PART_IN_USE`, `details.postCount`).

| 메서드와 경로 | 권한 | 설명 |
| --- | --- | --- |
| `GET /posts?kind=&cursor=` | 로그인 | 목록(커서 페이징). `unread` 표시 포함 |
| `GET /posts/unread-count` | 로그인 | 안 읽은 공지 수(게시판 탭 표시, 홈 카드) |
| `GET /posts/:id` | 로그인, 대상 | 상세. 반응 수, 내가 누른 반응, 공지는 읽음 N/M |
| `POST /posts` | 공지는 운영진, 소식은 활동 중인 단원 | 작성. 소식의 `notify`(알림 보내기)는 알림 이슈(#104)에서 추가. 단원의 소식 대상 파트는 자기 파트만 허용(아니면 403 `POST_FORBIDDEN`) |
| `GET /posts/form-options` | 로그인 | 작성 화면 선택지: 공지를 쓸 수 있는지, 소식 대상으로 고를 수 있는 파트(운영진은 공개 파트 전체, 단원은 자기 파트) |
| `PATCH /posts/:id` | 작성자 | 제목과 본문만 수정(종류와 대상은 바꿀 수 없음). 바뀐 것이 있을 때만 `editedAt` 갱신, 알림 없음 |
| `DELETE /posts/:id` | 작성자, 운영진 | 삭제 |
| `POST /posts/:id/read` | 로그인, 대상 | 읽음 기록(멱등). web이 공지 상세를 열 때 한 번 부른다 |
| `GET /posts/:id/reads` | 로그인, 대상 | 읽은 사람과 시각. 안 읽은 사람(`unread`)은 작성자, 운영진에게만 내려준다 |
| `PATCH /posts/:id/reactions` | 로그인, 대상 | 반응 켜기·취소(`{add, remove}` 이모지 배열). 이모지 문자를 그대로 저장하고 모양만 검사한다. 한 글에 서로 다른 이모지는 최대 30개 |
| `GET /posts/:id/comments` | 로그인, 대상 | 댓글(오래된 순)과 답글을 묶어서 준다. 지운 댓글(`DELETED`)은 작성자와 본문 없이 자리만, 가린 댓글(`HIDDEN`)은 본문 없이 온다 |
| `POST /posts/:id/comments` | 로그인, 대상 | 댓글·답글(`parentId`, 한 단계만, 500자). 글쓴이와 부모 댓글 쓴 사람에게 알림(`POST_COMMENT`) |
| `DELETE /posts/:id/comments/:commentId` | 작성자만 | 답글이 없으면 행을 지우고, 있으면 `deletedAt`만 채워 자리를 남긴다(마지막 답글이 지워지면 부모도 정리). 운영진도 남의 댓글은 지울 수 없다 |
| `PATCH /posts/:id/comments/:commentId/hidden` | 운영진 이상 | 가리기, 해제(`{hidden}`). 본문은 지우지 않는다 |
| `PUT /posts/:id/comments/:commentId/vote` | 로그인, 대상 | 좋아요·싫어요 하나만(`{vote: LIKE|DISLIKE|null}`). 가린·지운 댓글에는 불가 |
| `POST /profile/avatar/upload`, `PUT`·`DELETE /profile/avatar` | 로그인(신입 포함) | 내 프로필 사진. 작은 사진(256px)과 큰 사진(1024px)을 R2 임시 경로에 올린 뒤 저장 때 `avatars/<memberId>/<uuid>_s·_l`로 옮긴다 |
| `POST /posts/image-uploads` | 로그인 | 글 저장 전에 올릴 사진의 R2 presigned PUT 주소를 장수만큼 발급(임시 키 `tmp/<memberId>/<uuid>`). 형식, 크기, 장수(20장)를 검증 |
| `GET`·`PUT /push/preferences` | 로그인 | `NotificationPreference` 조회, 저장 |

- 본문은 에디터(Tiptap)가 만든 HTML 문자열이다. 서버가 저장 전에 `sanitize-html`로 허용한 태그(p, br, strong, em, u, s, h2, h3, ul, ol, li, blockquote, hr, span, a, 표 태그)와 속성(style의 color `#rrggbb`·text-align, 표 colspan/rowspan, 링크 href http(s))만 남긴다(`posts/post-body.ts`). 글자 수 상한(3000)은 태그를 뺀 글자로 검사하고, 목록 미리보기도 태그를 뺀 글자에서 자른다. 화면은 저장된 HTML을 그대로 그리므로 정리는 반드시 서버에서 한다.
- 요청 스키마는 `@gentle-brothers/shared`(`createPostSchema`: kind로 나눈 discriminated union, 공지는 title 필수, 소식은 title 선택, body 필수). 반응 이모지 검사와 상한(제목, 본문, 댓글 글자 수, 이미지 20장)도 shared에 둔다.
- 알림: `NotificationJobType`에 `POST_CREATED`(kind로 공지/소식 구분), `POST_COMMENT`를 추가한다. 글을 만드는 요청 안에서 작업을 만들고 바로 `runDue`로 처리해 스케줄러를 기다리지 않는다(7장과 같은 방식). 수신자는 handler가 보내는 시점에 대상 파트 단원 중 ACTIVE이고 작성자가 아니며 `NotificationPreference`가 켜진 단원으로 정한다. 알림 예약에 실패해도 글 저장은 성공한다.
- 안 읽은 공지 수는 내가 볼 수 있는 공지 중 내 `PostRead`가 없는 것의 개수다. 읽음은 상세를 열 때만 쓰므로 쓰기는 열람 한 번에 한 번이다.

## 5. 인증

1. web이 `/api/v1/auth/kakao`(또는 google)로 이동한다.
2. api가 OAuth 콜백을 받아 `AuthAccount`로 단원을 찾는다. 판별 기준은 `(provider, providerUserId)` 하나뿐이다. 없으면 단원을 만들지 않고 초대 코드 화면으로 보낸다(5.2).
3. api가 httpOnly, Secure, SameSite=Lax 쿠키로 액세스 토큰(15분)과 리프레시 토큰(30일, DB 저장, 회전)을 내려준다.
4. web은 토큰을 직접 다루지 않는다. 401이면 `/auth/refresh`를 한 번 시도한다.
5. 가드 순서(전역 `APP_GUARD` 4개): `AuthGuard`(로그인) → `MemberAccessGuard`(단원 상태, 신분) → `RolesGuard`(`@Roles`) → `PartScopeGuard`(파트장 범위).
6. 상태, 신분, 파트, 파트장 여부는 토큰이 아니라 요청마다 DB에서 읽는다(탈단, 권한 변경이 15분을 기다리지 않고 바로 반영됨). LEFT 단원은 항상 403 `MEMBER_LEFT`.
7. 남은 정보와 동의를 적기 전의 단원은 `@AllowBeforeInfo()`인 엔드포인트(로그인, 내 정보 작성, 로그아웃)만 호출할 수 있다. 나머지는 403 `INFO_REQUIRED`.
8. 신입(memberType=NEW)은 기본적으로 모든 엔드포인트가 막혀 있고, 허용할 엔드포인트에만 `@AllowNewMember()`를 붙인다(허용 목록 방식). 이렇게 해야 앞으로 만드는 기능이 실수로 신입에게 열리지 않는다. 막히면 403 `MEMBER_NOT_REGULAR`. 허용 범위는 기획서 4.1.1.1과 같다. `@AllowBeforeInfo()`와 `@AllowNewMember()`는 별개다. 운영진(STAFF)과 관리자(ADMIN)는 신분과 관계없이 신입 제한을 받지 않으므로, 첫 관리자도 신분을 REGULAR로 만들 필요는 없다.
9. 권한 단계: 관리자는 모든 엔드포인트를, 운영진은 관리자 전용(`@Roles(Role.ADMIN)`)을 뺀 모든 엔드포인트를 쓴다. 시스템 기능(권한 관리 등)은 `@Roles(Role.ADMIN)`을 붙이고, 모임 운영 기능은 `@Roles(Role.STAFF)`를 붙인다. 막히면 403 `ROLE_REQUIRED`.
10. 파트장 범위: 파트장 여부(`isPartLeader`)는 권한(role)과 별개다. 파트장에게 열 운영진 전용 엔드포인트에는 `@AllowPartLeader()`를 함께 붙이고(관리자 전용에는 효과가 없다), 파트 id가 요청의 params, query, body에 있으면 `@PartScope({ in, key })`로 범위를 건다. 파트장은 자기 파트일 때만 통과하고 운영진 이상은 모든 파트에 접근한다. 대상 자원에서 파트를 알아내야 하는 경우(예: 임시 출석 신청 → 신청자의 파트)는 서비스에서 `assertPartAccess(user, partId)`를 호출한다. 어긋나면 403 `PART_SCOPE_FORBIDDEN`이고, 범위를 확인할 수 없는 경우(요청에 파트 id가 없음)도 거절한다. 휴단 중이거나 소속 파트가 없는 파트장은 파트장 권한을 쓰지 못한다. 파트장 혼자서는 단원 목록 같은 다른 운영진 API를 쓸 수 없다.

### 5.2 초대 코드 (#79)

- `invite_code`: 단원, 코드의 HMAC(`codeHash`, 조회용)과 AES-GCM 암호문(`codeEncrypted`, 운영진 표시용), 만료, 사용, 폐기 시각, 발급한 사람. 키는 `PHONE_ENCRYPTION_KEY`를 함께 쓴다. 행은 지우지 않는다(이력).
- 유효한 코드는 사용, 폐기되지 않았고 만료 전이며 단원이 ACTIVE 또는 ON_LEAVE다. 발급은 `pg_advisory_xact_lock` 안에서 해 유효한 코드끼리 겹치지 않는다.
- API(`/invites`, 운영진 이상): `GET /invites`(상태 NOT_ISSUED, PENDING, EXPIRED, JOINED), `POST /invites/members`(이름, 파트로 등록하고 발급), `POST /invites/members/bulk`(여러 명, `dryRun`, 7일), `POST /invites/:memberId`(발급, 재발급), `POST /invites/bulk`. 대상이 STAFF, ADMIN이면 관리자만(403 `ROLE_REQUIRED`).
- 로그인: 연결된 단원이 없는 계정은 단원을 만들지 않고 30분짜리 서명 쿠키만 준 뒤 `/invite`로 보낸다. `POST /auth/invite`가 코드를 확인해 계정을 연결하고 세션을 만든다.
- 입력 제한: 틀린 입력을 `invite_attempt`에 남긴다. 계정당 10분에 5번, 전체 1시간에 50번(429 `INVITE_LOCKED`).
- 남은 정보: `privacyConsentedAt`이 없는 단원은 `GET/PUT /auth/profile` 등 `@AllowBeforeInfo()` API만 쓴다(403 `INFO_REQUIRED`). `/auth/me`의 `needsInfo`로 화면을 보낸다.
- 남은 정보를 저장하면 `MEMBER_JOINED` 작업으로 활동 중인 운영진에게 알린다.
- 첫 관리자: `pnpm --filter api build && pnpm --filter api invite:admin <이름> <파트>`.

### 5.0 판별 기준과 카카오톡 ID

- 로그인 판별은 OAuth 고유 ID(`providerUserId`: 카카오 회원번호, 구글 sub)만 쓴다. 카카오톡 ID는 단톡방 초대용 텍스트이고, 본인이 아무 값이나 적을 수 있어 판별에 쓰지 않는다.
- 이전의 가입 신청, 승인, 병합 흐름은 #82에서 없앴다. `member_approval_log`와 `member`의 `applied_at`, `merged_into_id`, `reject_reason`, `rejected_at`은 지난 이력이라 남겨 둔다.

## 6. 출석 판정

```
입장 요청(lat, lng):
  대상 단원이 아니면 403 EVENT_NOT_TARGET (신입의 연습 아닌 일정은 403 MEMBER_NOT_REGULAR)
  event가 진행 시간창(시작-30분 ~ 종료, 퇴장은 종료+30분) 밖이면 422
  distance = haversine(venue, 요청 좌표)
  distance > venue.radiusM 이면 422 ATTENDANCE_OUT_OF_RANGE (web은 임시 출석 안내)
  이미 입장했으면 409
  attendance 생성(checkInAt=now, distance 기록), 상태와 점수 계산

점수 계산(attendance, policy) — 순수 함수, 단위 테스트 필수:
  window = memberWindow(event, member.partId)   // 1부·2부로 나눈 연습은 단원마다 다르다
  late  = checkInAt > window.startsAt + lateAfterMin
  early = checkOutAt 없음 또는 checkOutAt < window.endsAt - earlyLeaveBeforeMin
  status/score = 출석, 지각, 조퇴, 지각+조퇴 중 하나와 정책 점수
```

- 판정과 점수는 api의 `calculateAttendance`, 거리는 `@gentle-brothers/shared`의 `distanceMeters`(web은 버튼 상태 표시에만 쓴다)가 계산한다. 퇴장 전에는 조퇴로 계산되므로, 모임이 끝나기 전 화면에서는 조퇴로 보여 주지 않는다.
- `memberWindow`는 `@gentle-brothers/shared`의 순수 함수다. 기준 시작은 자기 파트가 참석하는 첫 부의 시작, 기준 종료는 마지막 부의 끝이다. 파트가 없으면 일정 전체, 어느 부에도 없으면 null(대상 아님).
- 입장 버튼 허용 시간은 단원의 기준 시작 30분 전부터 일정 종료까지로 하고, 퇴장은 일정 종료 30분 뒤까지 허용한다.
- 일정 상세(`GET /events/:id`)는 홈의 입장 버튼이 쓰도록 내 입장·퇴장 시각(`myRecord`)과 적용되는 지각·조퇴 기준(`rules`)을 함께 준다. web은 입장할 수 있는 시간이 되면 위치를 확인해 버튼 상태를 정하고, 최종 판정은 서버가 한다.
- API는 `POST /events/:id/check-in`, `/check-out`(`lat`, `lng`, `accuracy`). 검증 순서는 대상 → 시간창 → 반경 → 중복이고, 퇴장도 같은 반경을 보고, 시간창은 종료 30분 뒤까지다(`CHECK_OUT_CLOSE_AFTER_MIN`). 입장 없이 퇴장하면 422 `NOT_CHECKED_IN`, 다시 퇴장하면 409 `ALREADY_CHECKED_OUT`. 좌표는 저장하지 않고 잰 거리(m, 반올림)만 남기며, 반경 판정도 이 값으로 한다. `accuracy`는 아직 쓰지 않는다.
- 입장/퇴장을 받는 일정은 `recordsAttendance`(연습, 또는 `Event.countsAttendance`를 켠 전체 대상 일정), 점수와 출석률에 반영하는 일정은 `countsForAttendance`(전체 대상인 연습, 또는 반영을 켠 일정)로 판단한다. 임시 출석, 출석 알림, 통계도 이 두 함수를 쓴다. 받지 않는 일정의 입장/퇴장은 403이다. 파트 일정의 `Attendance.score`는 저장돼 있어도 합산하지 않는다.
- 모임별 출석 현황은 `GET /events/:id/attendance`. 볼 수 있는 범위는 `attendanceViewScope`로 판단하고 권한이 없으면 403 `ROLE_REQUIRED`다.
- 내 출석 기록은 `GET /attendance/me?year=`(신입 허용). 결석은 행을 만들지 않고, 끝난 모임 중 그때 대상이었는데 기록이 없는 것으로 계산한다(`memberStateAt`).
- 임시 출석은 status=PENDING, 점수 없음. 승인되면 입장 시각 기준으로 다시 계산한다. 신청은 `POST /events/:id/attendance-request`(사유, 메모)이고 `checkInAt`에 신청 시각을 남긴다. 승인할 때는 `calculateApprovedRequest`를 쓴다(퇴장 기록이 없으면 정상 퇴장). 파트장 알림은 `ATTENDANCE_REQUESTED` 작업으로 보낸다. 승인은 `GET /attendance-requests`, `POST /attendance-requests/:id/approve|reject`(운영진, 파트장은 자기 파트)이고 `attendance_log`에 남긴다.
- 운영진 수정은 `GET`·`PUT /events/:eventId/attendance/:memberId`다. 상태와 시각, 사유를 받고 점수는 상태로 정한다. 본인 기록은 403, 대기 중인 임시 출석을 고치면 신청도 처리한 것으로 남긴다. 운영진이 정한 상태는 그 뒤 퇴장을 눌러도 바꾸지 않고, 결석으로 처리한 단원은 입장할 수 없다. 입장 시각으로 상태를 정하는 함수(`attendanceStatusOf`)는 shared에 두고 화면과 같이 쓴다.
- 운영진이 출석 상태를 수정하면 재계산하고 `AttendanceLog`를 남긴다.

### 6.0.3 일정 (ST-04)

- `GET /events/form-options`(할 수 있는 일, 장소, 파트, 묶음), `GET /events?from&to&cursor&limit`(기간과 겹치는 일정, 시작이 가까운 순, `{ items, nextCursor }`. 항목에 `isTarget`, `myVote`, `myAttendance`), `GET /events/:id`(상세: 장소 좌표, 투표 수, 1부·2부 대상 이름, 내 출석 기준, `canManage`. 수정 화면도 쓴다), `POST /events`, `PUT /events/:id`, `DELETE /events/:id`.
- 직책에 따라 권한이 달라 `@Roles`를 쓰지 않고 `events/event-access.ts`에서 검사한다. 거절은 403 `EVENT_FORBIDDEN`, 출석 기록이 있는 일정 삭제는 409 `EVENT_HAS_ATTENDANCE`(`details.attendanceCount`). 신입은 목록과 상세만 쓸 수 있고(`@AllowNewMember`) 연습만 보인다. 다른 종류의 상세는 403 `MEMBER_NOT_REGULAR`. 대상 판정은 shared의 `isEventTarget`(6.1).
- 시각은 시간대를 붙인 ISO 문자열로 받아 UTC로 저장한다. 화면은 Asia/Seoul로 입력하고 표시한다.
- 만들 때 현재 출석 규칙을 `policyId`로 연결하고 수정해도 바꾸지 않는다.
- 장소는 사용 중이어야 하고 대상 파트는 공개 중이어야 한다. 이미 쓰던 장소와 파트는 수정할 때 그대로 둘 수 있다.
- 연습(REHEARSAL)은 `runThrough`(기본 true)와 `pieceIds`를 받는다. 일정에 연결된 공연(`concertId`)이 있으면 그 공연의 곡만, 없으면 준비 중인 공연의 곡만 받는다. 공연이 없으면 곡 없이 저장하고, 연습이 아니면 곡을 비운다.
- 연습은 `split`(`{ secondStartsAt, first, second }`, 없으면 null)을 받는다. 부마다 `partIds`(비면 대상 전체), `runThrough`, `pieceIds`를 둔다. 2부 시작은 시작과 종료 사이여야 하고, 부의 파트는 일정 대상 안이어야 하며, 대상 파트는 어느 한 부에는 있어야 한다. `split`이 있으면 일정의 `runThrough`, `pieceIds`는 무시한다.
- `POST /events/bulk`는 `{ events: 일정 입력[] }`(연습만, 1~60개)를 받는다. 모두 검사한 뒤 한 트랜잭션으로 만들고, 실패하면 한 건도 만들지 않으며 `details.index`와 날짜가 붙은 메시지를 돌려준다. 제목은 화면이 `buildBulkTitle`(shared)로 만든다.
- 알림 작업(`NotificationJob`)은 M3에서 붙인다.
- 참석 투표: `PUT /events/:id/votes/me`(`{ response }`, 204)와 `GET /events/:id/votes`(대상 단원의 이름, 악기, 응답). 대상이 아니면 403 `EVENT_NOT_TARGET`, 시작 이후는 422 `VOTE_CLOSED`. 신입은 연습만. 악기 약어는 `Part.abbreviation`(파트 관리에서 고친다).

### 6.0.4 공연 곡 (ST-13)

- `GET/POST /concerts`, `PUT /concerts/:id`, `POST /concerts/:id/pieces`, `PUT /concerts/:id/pieces/order`, `PUT/DELETE /concerts/:id/pieces/:pieceId`. 모두 운영진 이상.
- `pieces/order`는 `{ pieces: [{ id, half }] }`로 그 공연의 곡을 모두 보낸다. 곡의 부를 바꿔 수정하면 그 부의 맨 뒤로 간다.
- 코드는 `scores` 모듈에 두고 M5 악보가 `Piece`를 가리킨다. 일정 화면은 `/events/form-options`의 `concert`로 곡을 받는다.

### 6.0.2 파트 묶음 (ST-09)

- `GET /part-groups`: `{ defaults, custom }`. `defaults`는 공개 파트를 `Part.section`별로 묶어 조회할 때 만든다(비어 있는 악기군과 악기군 없는 파트는 제외). `custom`은 운영진이 만든 묶음이며 비공개 파트도 `isActive=false`로 함께 준다.
- `GET /part-groups/options`: 일정 등록(#38) 선택지. 기본 묶음과 직접 만든 묶음을 합치고 `partIds`에는 공개 파트만 담는다. 파트가 하나도 없는 묶음은 뺀다.
- `POST /part-groups`, `PATCH /part-groups/:id`, `DELETE /part-groups/:id`, `PUT /part-groups/order`. 모두 `@Roles(STAFF)`.
- 일정에는 파트를 펼쳐 `EventTargetPart`에 저장하므로 묶음은 지울 수 있다.
- 파트 삭제(`DELETE /parts/:id`): 단원이 있거나 일정 대상으로 쓰인 파트는 409 `PART_IN_USE`. 묶음에만 든 파트는 묶음에서 빼고 삭제한다.

### 6.0.1 장소 관리 (ST-03)

- 일정 화면에서 입력한 장소는 일정 저장 때 `POST /events/venue`로 먼저 만든다(일정을 만들 수 있는 사람). `venue.isOneOff`이면 선택지에서 빠진다.

- `GET /venues`(비활성 포함, 일정 수 포함), `GET /venues/options`(사용 중인 장소만, 일정 등록 선택지), `POST /venues`, `PATCH /venues/:id`. 모두 `@Roles(STAFF)`이고 파트장과 신입에게는 열지 않는다.
- **삭제 API는 없다.** 일정이 장소를 가리키므로 `PATCH`로 `isActive=false`를 보내 끈다. 꺼진 장소는 `options`에서 빠지고, 이미 만든 일정은 그대로 유지된다.
- 반경(`radiusM`)은 기본 500, 100~2000 정수. 위도와 경도는 함께 보낸다. 검증은 `packages/shared`의 `createVenueSchema`, `updateVenueSchema`.
- 지도 SDK 선택은 `docs/adr/0002-map-sdk-kakao.md`. 좌표는 지도에서 고른 값을 저장하고, 반경 판정은 서버 계산이다.

### 6.0 출석 규칙 설정 (ST-06)

- `GET /attendance-policy`: 지금 적용 중인 규칙(`effectiveFrom`이 지났고 가장 최근인 행). `PUT /attendance-policy`: 새 규칙 저장. 둘 다 `@Roles(STAFF)`이고 파트장과 신입에게는 열지 않는다.
- 저장하면 기존 행을 고치지 않고 `effectiveFrom = 저장 시각`인 새 행을 추가한다. 현재 규칙과 값이 모두 같으면 행을 만들지 않는다.
- 일정은 만들 때 그 시점의 현재 규칙(`AttendancePolicyService.findCurrentRow`)을 `policyId`로 가리킨다. 그래서 **규칙을 바꿔도 이미 만든 일정에는 그 당시 규칙이 그대로 적용된다**(재계산하지 않는다).
- 입력 검증은 `packages/shared`의 `attendancePolicySchema`: 분 0~180 정수, 점수 0.0~9.9(소수 첫째 자리), 정단원 전환 횟수 1~99 정수. 화면의 적용 예시도 shared의 `buildExample`로 계산한다.

### 6.1 일정 대상자

```
isTarget(event, member) =
  member.status == ACTIVE
  and (member.memberType == REGULAR or event.type == REHEARSAL)
  and (event.targetScope == ALL or member.partId in event.targetParts)
```

- 투표, 입장/퇴장, 알림, 출석 통계는 모두 `isTarget`인 단원만 대상으로 한다.
- 대상이 아닌 단원이 입장을 요청하면 403 `EVENT_NOT_TARGET`.

### 6.2 정단원 전환 제안

- 횟수는 `MemberActivityService.countPromotionAttendance`가 센다: 공식 연습(전체 대상 `REHEARSAL`)의 출석, 지각, 조퇴(`PENDING`, `REJECTED`, 결석 제외. 파트 연습 제외) + 과거 출석(`LegacyAttendance`).
- 출석이 확정될 때(입장 처리, 임시 출석 승인, 운영진 수정) 신입이면 공식 연습(전체 대상 REHEARSAL)의 출석·지각·조퇴 횟수를 센다.
- `promotionAttendCount` 이상이고 `promotionSuggestedAt`이 비어 있으면 값을 기록하고 운영진 전원에게 알림 작업을 만든다. 한 번만 제안한다.
- 운영진이 승인하면 memberType=REGULAR, 보류하면 `promotionDeferredAt`을 기록하고 ST-08 목록에 남긴다.

- 구현(`PromotionsService`): 입장, 임시 출석 승인, 운영진 수정 뒤에 `check(memberId)`를 부른다. `promotionSuggestedAt`이 비어 있을 때만 채우고 `PROMOTION_SUGGESTED`를 예약한다(운영진 전원). `GET /promotions`, `POST /promotions/:memberId/approve|defer`(운영진). 승인은 신분을 REGULAR로 바꾸고 상태 이력을 남긴다.

### 6.2 과거 출석, 연도별 점수

- 별도 단원 등록 API는 없다(`/members/registrations` 제거). 초대(`/invites`)가 단원을 만든다.

- 단원 상태를 LEFT로 바꾸면 그 단원의 리프레시 토큰을 모두 폐기하고, 인증 가드가 LEFT 단원을 거절한다. 로그인 수단 해제는 `AuthAccount` 행 삭제이며 해제 사실을 이력에 남긴다.

- 파트(`Part`)에는 악기군 `section`(금관악기, 목관악기, 현악기, 퍼커션·피아노, 지휘, 비어 있을 수 있음)을 둔다. 초대와 단원 수정 화면이 파트를 악기군별 선택칩으로 묶어 보여 줄 때 쓰고, 비어 있는 파트는 "기타"로 묶는다. 파트 추가와 수정(ST-10)에서 지정한다. 기본 파트의 악기군은 마이그레이션과 시드가 채운다.
- 입단 시점은 `joinedYear`와 `joinedMonth`(1~12, 선택)로 저장한다. 초대는 이번 달로 채우고 단원 수정에서 고친다.
- 단원 관리(ST-02, 운영진 이상): `GET /members`(목록. `q`, `partId`, `memberType`, `status`(쉼표로 여러 개, 비우면 활동+휴단)와 상태별 건수), `GET /members/:id`(상세. 전화번호 복호화, 로그인 수단, 과거 출석 날짜, 연도별 점수), `PATCH /members/:id`(보낸 항목만 수정. `role`과 `status`는 받지 않는다(앱 권한은 AD-01), 과거 출석 날짜와 연도별 점수는 보내면 그 목록으로 통째로 바꿈), `POST /members/:id/status`(활동, 휴단, 탈단), `DELETE /members/:id/auth-accounts/:accountId`(로그인 수단 해제).
- 이름 검색은 `matchesKoreanName`(초성, 혼합, 입력 중 글자)으로 서버에서 거른다. 이전에 병합으로 끝난 단원(`mergedIntoId`)은 목록과 상세에서 제외한다.
- 탈단으로 바꾸면 리프레시 토큰을 모두 폐기하고, 인증 가드가 요청마다 상태를 보므로 남은 액세스 토큰도 바로 막힌다. 로그인 수단을 해제하면 세션도 폐기하고 `auth_account_unlink_log`에 누가 어느 수단을 해제했는지 남긴다(계정 식별자는 남기지 않는다).
- 파트장은 파트마다 활동, 휴단 단원 한 명이다. 이미 있으면 409 `PART_LEADER_TAKEN`(`details.leaderName`)이고, 기존 파트장을 먼저 해제해야 한다. 탈단 단원은 세지 않는다.
- 과거 출석은 `LegacyAttendance`에 날짜만 저장한다. 정단원 조건 횟수는 `Attendance`(연습 출석, 지각, 조퇴)와 `LegacyAttendance`를 더해 센다. `MemberActivityService.countPromotionAttendance`가 이 합계를 돌려주며, `Attendance` 모델이 생기기 전에는 과거 출석만 센다. 출석 모델을 만드는 작업에서 앱 출석 횟수를 더해야 한다.
- 앱 도입 전 연도별 점수는 `LegacyYearScore`에 저장하고 단원 상세에만 보여 준다. 연도별 통계 API는 `Attendance`에서 계산한 값만 돌려준다.
- 연도별 출석 점수는 `Attendance.score`를 일정 시작 시각(Asia/Seoul)의 연도별로 합해서 구한다. `Attendance` 기록은 지우지 않으므로 해마다 값이 남고, 탈단 뒤 연락처를 지워도 이름과 연도별 점수는 남는다. 연도별 합계는 정책이 바뀌어 재계산되면 함께 바뀐다.

## 7. 알림

- 일정 생성/수정 시 `NotificationJob`을 만든다(10분 전, 지각 기준 시각).
- Cloud Scheduler가 `/internal/jobs/run`(공유 비밀 헤더)을 호출해 `runAt <= now`인 작업을 처리한다. 무료 한도(Neon의 DB 깨어 있는 시간)를 아끼려고 호출은 모임 시간대로 한정한다(아래 스케줄러 등록). 출석 알림은 모임 시각 전후에, 투표 재촉(시작 3일·1일 전)은 시작과 같은 시각에 나가므로 토요일 모임이면 수요일, 금요일 저녁에도 호출이 필요하다.
- 일정을 만들면(한 명, 일괄 모두) 등록 알림은 스케줄러를 기다리지 않고 그 요청 안에서 바로 처리한다. 서버가 이미 깨어 있고, Cloud Run은 응답 뒤 CPU를 줄이므로 요청 안에서 끝까지 기다린다. 실패해도 일정 저장은 성공한다.
- 같은 작업을 두 번 실행해도 알림이 한 번만 가도록 상태를 잠그고 처리한다.
  - 알림을 만드는 기능은 `NotificationQueue.register`로 유형별 handler를 등록하고 `schedule`로 예약한다. 대상과 문구는 보내는 시점에 handler가 만들고(그때 보낼 이유가 없으면 취소), 휴단·탈단·대상이 아닌 단원은 실행기가 한 번 더 거른다.
  - 일정 시각이 바뀌면 같은 `dedupeKey`로 다시 예약한다. 일정을 지우면 작업도 지워진다.
  - 실패하면 다음 실행에서 받지 못한 기기에만 다시 보내고, 세 번 실패하면 FAILED로 둔다. 5분 넘게 PROCESSING이면 다시 잡는다. 이때 드물게 두 번 갈 수 있어, 같은 `tag`로 보내 기기에서 하나로 겹치게 한다.
- 스케줄러 등록(M4 배포 때). 비밀 값은 api의 `INTERNAL_JOB_SECRET`과 같게 한다.

  ```bash
  # 수·금·토 17~22시(Asia/Seoul)에 1분마다. 모임 요일이 바뀌면 요일만 고친다.
  gcloud scheduler jobs create http notification-jobs \
    --location=asia-northeast3 --time-zone="Asia/Seoul" --schedule="* 17-21 * * 3,5,6" --http-method=POST \
    --uri="https://<api 주소>/api/v1/internal/jobs/run" \
    --headers="X-Internal-Secret=<INTERNAL_JOB_SECRET>"
  ```
  - 호출하지 않는 시간에 밀린 작업은 다음 호출 때 처리된다. 일정을 만들 때의 등록 알림은 위 스케줄과 무관하게 바로 나간다.
- 웹 푸시는 VAPID 키를 쓰고, 만료된 구독(404, 410)은 지운다. 키(`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`)가 없으면 알림만 꺼지고 앱은 동작한다.
- 구독 API: `GET /push/public-key`, `PUT`·`DELETE /push/subscription`, `POST /push/test`(내 기기에만). 신입도 쓴다. endpoint는 브라우저 푸시 서비스의 https 주소만 받는다(서버가 그 주소로 요청을 보내기 때문).
- 발송 내용은 `PushMessage`(title, body, url)다. service worker는 vite-plugin-pwa(generateSW)가 만들고, 푸시 수신과 클릭 처리는 `apps/web/public/push-sw.js`에 있다. `/api` 이동은 service worker가 가로채지 않는다.
- 출석 알림(`AttendanceRemindersService`): 출석을 받는 일정만, `ATTENDANCE_START`(시작 10·5·1분 전)와 `ATTENDANCE_MISSING`(시작 + 일정의 지각 기준 분). '참석'에 투표했고 입장이나 임시 출석 신청이 없는 단원에게만 보낸다. 1부·2부 연습은 시작 시각마다 예약하고 `memberWindow`의 시작이 같은 단원에게 보낸다. 종료 시각에는 `CHECK_OUT_MISSING`을 일정마다 하나 예약해, 입장하고 퇴장하지 않아 조퇴 상태인 단원에게 보낸다(종료 30분 뒤부터는 보내지 않는다).
- 로컬에는 스케줄러가 없어 `pnpm --filter api jobs:dev`가 20초마다 실행 엔드포인트를 부른다.
- 투표 알림(`VoteNotificationsService`): `EVENT_CREATED`(등록 직후, 일괄 등록은 한 건), `VOTE_REMINDER`(시작 3일·1일 전, 미투표자). 시작 시각이 바뀌면 사전 알림을 다시 잡는다. 직접 발송은 `POST /events/:id/vote-nudge`로 바로 보내고, `VOTE_NUDGE` 행(일정당 하나, status DONE)으로 1시간 제한(429)을 지킨다. 알림 예약에 실패해도 일정 저장은 성공한다.

## 8. 파일 (M5, M7 이미지)

- 업로드: api가 R2 presigned PUT URL을 발급하고 web이 직접 올린다.
- 다운로드: 로그인한 단원에게만 짧은 만료의 presigned GET URL을 준다.
- 글 이미지(M7): 글을 저장하기 전에 올리는 방식이다.
  1. 작성 화면은 사진을 브라우저 메모리에만 담아 두고 저장할 때 한 장씩 줄인다(한꺼번에 줄이면 모바일 메모리가 모자란다). 라이브러리 없이 canvas로 본 이미지(긴 변 1600px)와 썸네일(400px)을 `image/webp`로 만들고, 브라우저가 WebP로 저장하지 못하면 JPEG로 만든다. 다시 그리면서 EXIF(촬영 위치 등)가 지워진다. 사진 방향은 `createImageBitmap`의 `imageOrientation: 'from-image'`로 맞춘다.
  2. `POST /posts/image-uploads`로 받은 주소(본 이미지와 썸네일 각각)로 R2에 직접 올린다. 서버를 거치지 않는다. 키는 `tmp/<memberId>/<uuid>`, 썸네일은 `<uuid>_t`.
  3. 모두 올라가면 `POST /posts`에 키 목록을 보낸다. 서버는 키가 본인의 `tmp/` 접두사인지, 객체가 있는지, 크기와 형식이 맞는지 확인한 뒤 `posts/<postId>/<uuid>`로 옮기고 `PostImage`를 만든다. 하나라도 실패하면 글을 저장하지 않는다.
  4. 저장하지 않고 남은 `tmp/` 객체는 R2 수명 주기 규칙으로 하루 뒤 지운다.
  - 글을 볼 수 있는 단원에게만 presigned GET을 주고(`GET /posts/:id`가 `images: [{ url, thumbUrl, width, height }]`를 돌려준다), 글을 지우면 객체도 지운다. JPG·PNG·WebP, 줄인 뒤 5MB 이하, 글당 20장. 보기는 목록과 글에는 썸네일, 탭하면 전체 화면 뷰어(한 장씩, 좌우 넘기기, 확대)에서 본 이미지를 불러온다.
  - 다운로드(뷰어 오른쪽 위 버튼): 한 장은 `GET /posts/:id/images/:imageId/download`가 `response-content-disposition=attachment`를 붙인 presigned GET 주소를 돌려주고 브라우저가 그 주소로 받는다. 모두 받기는 서버가 묶지 않고(Cloud Run의 CPU와 메모리를 쓰므로) 브라우저가 사진을 받아 `fflate`로 zip 하나로 묶는다(WebP는 이미 압축돼 있어 저장만 하고 다시 압축하지 않는다). 이를 위해 R2 버킷에 web 주소를 허용하는 CORS 규칙(GET)이 필요하다. 아이폰 Safari는 여러 파일 내려받기가 불편하므로 가능하면 공유 시트(`navigator.share`)로 사진 앱에 저장하게 하고, 안 되면 zip으로 받는다. 받는 파일은 줄인 본 이미지다.
  - 비용 원칙: R2는 내려받는 트래픽이 무료이고 무료 구간(저장 10GB, 쓰기 요청 월 100만, 읽기 월 1000만, 요금 페이지에서 확인)이 우리 규모를 넉넉히 덮는다. 압축으로 용량과 요청 크기를 줄이고, 서버를 거치지 않으며, 임시 객체는 수명 주기로 지워 쌓지 않는다. 같은 사진을 다시 받지 않도록 presigned 주소의 서명 시각을 한 시간 단위로 맞춰 한 시간 안에는 같은 주소를 돌려주는 방안을 구현할 때 검토한다.
  - 악보(M5)의 PDF는 브라우저에서 줄이지 않고 그대로 저장하며 용량 상한(예: 20MB)만 둔다. 스캔 이미지는 위와 같은 압축을 쓴다.

## 9. 배포와 CI/CD

- PR: 설치 → Prisma generate → lint → build → test (현재 CI)
- main 머지 후(추가 예정): `prisma migrate deploy`(운영 direct URL) → 성공하면 api 이미지 빌드·Cloud Run 배포 → web 빌드·정적 호스팅 배포
- 마이그레이션이 실패하면 배포를 멈춘다.

## 10. 보안과 개인정보

- 전화번호는 앱 레벨 암호화(AES-256-GCM)로 저장한다. 키는 환경 변수 `PHONE_ENCRYPTION_KEY`(base64 32바이트)이고, 저장 형식은 `v1.<iv>.<tag>.<암호문>`이다. 키를 바꾸면 기존 값을 풀 수 없으므로 운영에서는 바꾸지 않는다(바꿔야 하면 재암호화 작업이 필요).
- 로그와 오류 보고에 연락처, 원본 좌표를 남기지 않는다
- 공지 읽음 기록(이름, 읽은 시각)은 단원에게 보이므로 개인정보 처리방침에 적는다. 안 읽은 사람 명단은 작성자와 운영진 응답에만 넣는다. 글 본문과 댓글은 로그와 오류 보고에 남기지 않는다.
- 백업: Neon 복원 기능 + 매일 `pg_dump`를 R2 또는 NAS에 보관, 월 1회 복원 테스트

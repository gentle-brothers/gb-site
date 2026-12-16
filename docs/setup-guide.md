# 개발 환경 가이드

새로 합류한 개발자가 이 문서만 보고 로컬에서 실행할 수 있게 정리한다.

## 왜 모노레포인가

저장소 하나에 프론트(`apps/web`), 백엔드(`apps/api`), 공유 타입(`packages/shared`)을 둔다. 기능 하나(API + 화면)를 PR 하나로 끝내고, 출석 상태나 직책 같은 타입을 양쪽이 같이 쓰고, 담당자가 바뀌어도 저장소 하나만 넘기면 되기 때문이다.

## 버전

Node 26 LTS(`.nvmrc`), pnpm(corepack), NestJS 12 ESM, Prisma 7, React 19, Vite, Tailwind CSS v4, shadcn/ui, TanStack Query, React Router, vite-plugin-pwa.

## 처음 실행

Node 25부터는 corepack이 Node에 포함되지 않으므로 먼저 따로 설치한다.

```bash
npm i -g corepack@latest && corepack enable
pnpm install                              # shared 자동 빌드
cp apps/api/.env.example apps/api/.env    # DATABASE_URL 채우기
pnpm dev:api                              # 백엔드
pnpm dev:web                              # 프론트
```

### 지도 키 (장소 관리)

장소 관리의 지도와 주소 검색은 카카오맵을 쓴다. 키가 없어도 앱은 실행되지만 장소 화면에서 "지도를 불러오지 못했어요"가 나온다. 선택한 이유는 `docs/adr/0002-map-sdk-kakao.md`.

1. [카카오 Developers](https://developers.kakao.com) > 내 애플리케이션 > 로그인에 쓰는 앱 > **앱 키**에서 **JavaScript 키**를 복사한다. (로그인용 REST API 키와 다른 값이다.)
2. **플랫폼 > Web**에 사이트 도메인을 등록한다. 로컬은 `http://localhost:5173`. 포트까지 정확히 같아야 한다. 배포 도메인은 배포 때 추가한다.
3. **제품 설정 > 카카오맵**에서 사용 설정을 ON으로 바꾼다.
4. `cp apps/web/.env.example apps/web/.env.local` 후 `VITE_KAKAO_MAP_JS_KEY`에 키를 넣고 `pnpm dev:web`을 다시 시작한다. (`.env.local`은 커밋되지 않는다.)

## WebStorm 설정

1. File > Open으로 `gentle-brothers` 루트 폴더를 연다. 앱 폴더를 따로 열지 않는다.
2. Settings > Languages & Frameworks > Node.js: Node interpreter를 26으로, Package manager를 pnpm으로 지정한다.
3. Settings > Languages & Frameworks > TypeScript: 각 앱의 `node_modules/typescript`를 쓰도록 둔다.
4. Settings > Languages & Frameworks > JavaScript > Code Quality Tools: web과 api 모두 oxlint를 쓰므로 oxlint를 자동 감지로 켠다. Prettier는 On save로 켠다.
5. Run 구성은 `.idea/runConfigurations`에 공유돼 있다: `web`, `api`, 둘을 함께 띄우는 `web + api`.
6. 백엔드 디버깅은 `api` 구성을 Debug로 실행한다.
7. Database 도구 창에 Neon PostgreSQL을 연결해 두면 테이블을 바로 볼 수 있다.

## Git 규칙

- `main` 브랜치 보호(PR 필수)를 GitHub 저장소 설정에서 켠다.
- 브랜치: `feat/<이슈번호>-<요약>`, `fix/<이슈번호>-<요약>`
- 커밋: Conventional Commits
- `.env`는 커밋하지 않는다. 새 변수는 `.env.example`에 추가한다.

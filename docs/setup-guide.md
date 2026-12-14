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

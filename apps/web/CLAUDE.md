# apps/web (프론트엔드)

React + Vite + TypeScript로 만든 모바일 우선 PWA. 단원은 주로 휴대폰으로, 운영진은 휴대폰과 PC 모두에서 쓴다.

## 명령어

- 개발 서버: `pnpm dev`
- 빌드: `pnpm build` / 미리보기: `pnpm preview`
- 린트: `pnpm lint` / 테스트: `pnpm test` (Vitest + Testing Library)

## 스택

- 라우팅: React Router
- 서버 상태: TanStack Query. 서버 데이터를 전역 상태(useState, Context)에 복사해 두지 않는다.
- UI: Tailwind CSS + shadcn/ui. 새 컴포넌트가 필요하면 먼저 shadcn/ui에 있는지 확인한다.
  - 추가는 `pnpm exec shadcn add <이름>`(apps/web에서). 가져온 뒤 프로젝트 토큰에 맞게 고친다(반지름 0, 터치 영역 44px, `text-body` 같은 글자 크기 토큰). 직접 만들지 않는다.
  - CLI가 `import { cn } from "cn"`을 만들고 `cn` 패키지를 `package.json`에 넣는다. 둘 다 잘못된 것이므로 import를 `@/lib/utils`로 고치고 `pnpm remove cn`을 한다. `cn`은 `src/lib/utils.ts`에 있고, 글자 크기 토큰을 tailwind-merge에 등록해 둔 것이라 바꾸지 않는다.
  - `--overwrite`는 우리가 고친 컴포넌트를 덮어쓰니, 쓰기 전에 `git diff`로 고친 내용을 확인한다.
- 폼: react-hook-form + zod. 스키마는 가능하면 `@gentle-brothers/shared`의 것을 재사용한다.
- PWA: vite-plugin-pwa (manifest, service worker, 웹 푸시)

## 폴더 규칙

```
src/
├─ app/          # 라우터, 프로바이더, 레이아웃
├─ pages/        # 라우트 단위 화면 (member/, staff/, admin/)
├─ features/     # 기능 단위 (attendance/, events/, scores/, auth/)
│  └─ <feature>/ api.ts, hooks.ts, components/
├─ components/   # 공용 UI (shadcn/ui 포함 components/ui)
├─ lib/          # api 클라이언트, 유틸
└─ styles/
```

- API 호출은 `features/<feature>/api.ts`에만 두고, 컴포넌트에서 fetch를 직접 부르지 않는다.
- 운영진 전용 화면은 `pages/staff`, 관리자 전용은 `pages/admin`에 두고 라우트 가드로 권한을 확인한다. 화면에서 숨기는 것과 별개로 API도 권한을 검사한다.

## 디자인 규칙

- 모바일 375px 폭에서 먼저 확인하고, 운영진 관리 화면은 1280px에서도 확인한다.
- 색, 글꼴, 간격은 Tailwind 테마 토큰(`tailwind` 설정, CSS 변수)만 쓴다. 임의의 hex 값이나 px 값을 컴포넌트에 직접 쓰지 않는다.
- 터치 영역은 최소 44px. 출석 버튼처럼 핵심 동작은 화면 하단, 한 손으로 누를 수 있는 위치에 둔다.
- 톤: 차분하고 정돈된 클래식 느낌. 과한 그라데이션, 그림자, 이모지는 쓰지 않는다.
- 다크 모드를 고려해 색은 항상 토큰으로 지정한다.
- 모든 문구는 한국어. 버튼은 동사로 끝낸다("입장하기", "사유 남기기").

## 출석 화면 주의점

- 위치는 `navigator.geolocation.getCurrentPosition`을 `enableHighAccuracy: true`, 타임아웃 10초로 요청한다. 실패하거나 권한이 없으면 바로 "사유 남기고 임시 출석" 버튼을 보여준다.
- 반경 판정은 서버가 최종 결정한다. 프론트의 거리 계산은 버튼 활성화 표시용이다.
- 위치 정보는 HTTPS에서만 동작한다. 로컬 개발은 `localhost`라 괜찮지만, 휴대폰 실기기 테스트는 HTTPS 터널을 쓴다.

## 웹 푸시

- iOS는 16.4 이상이고 홈 화면에 추가한 경우에만 푸시를 받을 수 있다. 첫 로그인 뒤 "홈 화면에 추가하고 알림 켜기" 안내를 보여준다.
- 알림 권한 요청은 반드시 사용자가 버튼을 눌렀을 때만 띄운다. 페이지 진입 시 자동으로 요청하지 않는다.

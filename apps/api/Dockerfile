# api 이미지. 빌드 컨텍스트는 저장소 루트다: docker build -f apps/api/Dockerfile .
FROM node:26-slim AS build
ENV CI=true
RUN npm install -g pnpm@10.25.0
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile
# 클라이언트 생성에는 DB 연결이 필요 없다. 설정 파일이 요구하는 자리만 채운다.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build pnpm --filter api exec prisma generate
RUN pnpm --filter api build

FROM node:26-slim AS run
ENV NODE_ENV=production CI=true
RUN npm install -g pnpm@10.25.0
WORKDIR /repo
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
# 운영에 필요한 패키지만 설치한다. 루트 postinstall(shared 빌드)은 돌리지 않고 빌드 결과를 복사한다.
RUN pnpm install --frozen-lockfile --prod --ignore-scripts --filter api...
COPY --from=build /repo/packages/shared/dist packages/shared/dist
COPY --from=build /repo/apps/api/dist apps/api/dist
USER node
WORKDIR /repo/apps/api
# Cloud Run이 PORT를 넣어 준다.
CMD ["node", "dist/main"]

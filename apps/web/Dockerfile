# syntax=docker/dockerfile:1.7

FROM node:24-alpine AS build
WORKDIR /repo

RUN npm install --global pnpm@11.7.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY packages/config/package.json packages/config/
COPY packages/shared-schemas/package.json packages/shared-schemas/
COPY packages/crypto/package.json packages/crypto/
COPY packages/api-client/package.json packages/api-client/
COPY apps/web/package.json apps/web/
COPY apps/extension/package.json apps/extension/
COPY apps/api/package.json apps/api/

RUN pnpm install --frozen-lockfile --ignore-scripts

COPY . .

RUN pnpm --filter @workdesk/crypto build \
    && pnpm --filter @workdesk/api-client build \
    && pnpm --filter @workdesk/web build

FROM alpine:3.22 AS export
WORKDIR /srv

COPY --from=build /repo/apps/web/dist/browser /srv/workdesk-web

CMD ["sh", "-c", "rm -rf /export/* /export/.[!.]* 2>/dev/null || true; cp -r /srv/workdesk-web/. /export/"]

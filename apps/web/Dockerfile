# ---- 构建阶段 ----
FROM node:26-alpine AS builder
RUN corepack enable
WORKDIR /app

COPY pnpm-lock.yaml package.json pnpm-workspace.yaml ./
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/

RUN pnpm install --frozen-lockfile

COPY apps/web/ ./apps/web/
COPY packages/shared/ ./packages/shared/

RUN pnpm --filter @dotcms/shared build
RUN pnpm --filter @dotcms/web postinstall
RUN pnpm --filter @dotcms/web build

# ---- 生产阶段 ----
FROM node:26-alpine AS production
RUN corepack enable && addgroup -g 1001 -S web && adduser -S web -u 1001

WORKDIR /app

COPY --from=builder /app/pnpm-lock.yaml /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder /app/apps/web/package.json ./apps/web/
COPY --from=builder /app/packages/shared/package.json ./packages/shared/

RUN pnpm install --frozen-lockfile --prod

COPY --from=builder /app/apps/web/.output ./.output/
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist/

RUN chown -R web:web /app

USER web
EXPOSE 3001

ENV HOST=0.0.0.0
ENV PORT=3001

CMD ["node", ".output/server/index.mjs"]

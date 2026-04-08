# ---- 构建阶段 ----
FROM node:22-alpine AS builder
RUN corepack enable
WORKDIR /app

COPY pnpm-lock.yaml package.json ./
COPY apps/api/package.json ./apps/api/
COPY packages/shared/package.json ./packages/shared/
COPY packages/db/package.json ./packages/db/

RUN pnpm install --frozen-lockfile

COPY apps/api/ ./apps/api/
COPY packages/shared/ ./packages/shared/
COPY packages/db/ ./packages/db/

RUN pnpm --filter @dotcms/shared build
RUN pnpm --filter @dotcms/db generate
RUN pnpm --filter @dotcms/api build

# ---- 生产阶段 ----
FROM node:22-alpine AS production
RUN corepack enable && addgroup -g 1001 -S api && adduser -S api -u 1001

WORKDIR /app

COPY --from=builder /app/pnpm-lock.yaml /app/package.json ./
COPY --from=builder /app/apps/api/package.json ./apps/api/
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/packages/db/package.json ./packages/db/

RUN pnpm install --frozen-lockfile --prod

COPY --from=builder /app/apps/api/dist ./apps/api/dist/
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist/
COPY --from=builder /app/packages/db/dist ./packages/db/dist/
COPY --from=builder /app/packages/db/prisma ./packages/db/prisma/

RUN mkdir -p /app/uploads
RUN chown -R api:api /app

USER api
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --retries=3 \
  CMD wget -qO- http://localhost:3000/health || exit 1

CMD ["node", "apps/api/dist/index.js"]

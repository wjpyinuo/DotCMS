# syntax=docker/dockerfile:1
# DotCMS API — 多阶段构建（E3 优化）
#
# 优化点:
#   - BuildKit cache mount 加速 pnpm install
#   - 精确 COPY package.json 减少缓存失效
#   - 生产阶段仅安装 production 依赖

# ---- 构建阶段 ----
FROM node:25-alpine AS builder
RUN corepack enable
WORKDIR /app

# 先复制依赖声明（利用 Docker 缓存层）
COPY pnpm-lock.yaml package.json pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/
COPY packages/shared/package.json ./packages/shared/
COPY packages/db/package.json ./packages/db/

# --mount=cache 加速重复构建（需 BuildKit）
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# 复制源码
COPY apps/api/ ./apps/api/
COPY packages/shared/ ./packages/shared/
COPY packages/db/ ./packages/db/

RUN pnpm --filter @dotcms/shared build
RUN pnpm --filter @dotcms/db generate
RUN pnpm --filter @dotcms/api build

# ---- 生产阶段 ----
FROM node:25-alpine AS production
RUN corepack enable && addgroup -g 1001 -S api && adduser -S api -u 1001

WORKDIR /app

COPY --from=builder /app/pnpm-lock.yaml /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder /app/apps/api/package.json ./apps/api/
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/packages/db/package.json ./packages/db/

RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --prod

COPY --from=builder /app/apps/api/dist ./apps/api/dist/
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist/
COPY --from=builder /app/packages/db/dist ./packages/db/dist/
COPY --from=builder /app/packages/db/prisma ./packages/db/prisma/

RUN mkdir -p /app/uploads && chown -R api:api /app

COPY apps/api/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

USER api
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --retries=3 \
  CMD wget -qO- http://localhost:3000/health || exit 1

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["apps/api/dist/index.js"]

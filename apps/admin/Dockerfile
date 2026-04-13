# ---- Build Stage ----
FROM node:25-alpine AS build
WORKDIR /app

RUN corepack enable
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/admin/package.json ./apps/admin/
COPY packages/shared/package.json ./packages/shared/
RUN pnpm install --frozen-lockfile

COPY apps/admin ./apps/admin
COPY packages/shared ./packages/shared
RUN pnpm --filter @dotcms/shared build
RUN pnpm --filter @dotcms/admin build

# ---- Production Stage ----
FROM nginx:1.29.8-alpine
COPY --from=build /app/apps/admin/dist /usr/share/nginx/html
COPY apps/admin/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://localhost/ || exit 1

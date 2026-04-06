FROM node:22-alpine AS builder

WORKDIR /app

# 复制 package 文件
COPY package*.json ./

# 安装依赖
RUN npm ci --production=false

# 复制源码
COPY . .

# 生成 Prisma Client
RUN npx prisma generate

# 构建 TypeScript
RUN npx tsc --noEmit || true

# 构建后台管理前端
WORKDIR /app/admin
COPY admin/package*.json ./
RUN npm ci && npm run build

# ========== 生产镜像 ==========
FROM node:22-alpine

WORKDIR /app

RUN apk add --no-cache tini

# 复制依赖
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package*.json ./

# 复制源码
COPY --from=builder /app/src ./src
COPY --from=builder /app/templates ./templates
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/config ./config

# 复制 Prisma schema 和生成的 client
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma

# 复制配置文件
COPY --from=builder /app/config ./config

# 复制后台前端（构建产物）
COPY --from=builder /app/admin/dist ./admin/dist

# 创建必要目录
RUN mkdir -p uploads logs data

# 健康检查
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/config || exit 1

EXPOSE 3000

ENTRYPOINT ["/sbin/tini", "--"]
# 使用 tsx 运行 TypeScript 源码（单一入口）
CMD ["npx", "tsx", "src/app.ts"]

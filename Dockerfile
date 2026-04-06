FROM node:20-alpine AS builder

WORKDIR /app

# 复制 package 文件
COPY package*.json ./

# 安装依赖
RUN npm ci --production=false

# 复制源码
COPY . .

# 生成 Prisma Client
RUN npx prisma generate

# 构建后台管理前端
WORKDIR /app/admin
COPY admin/package*.json ./
RUN npm ci 2>/dev/null || true

# ========== 生产镜像 ==========
FROM node:20-alpine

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

# 复制后台前端（如果构建成功）
COPY --from=builder /app/admin/dist ./admin/dist 2>/dev/null || true

# 创建必要目录
RUN mkdir -p uploads logs data

# 健康检查
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/config || exit 1

EXPOSE 3000

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "src/app.js"]

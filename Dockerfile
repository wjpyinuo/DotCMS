# 多阶段构建 - 生产环境
FROM node:22-alpine AS builder

WORKDIR /app

# 构建 admin 前端
COPY admin/package.json admin/package-lock.json* ./admin/
RUN cd admin && npm ci
COPY admin/ ./admin/
RUN cd admin && npm run build

# 生产阶段
FROM node:22-alpine

WORKDIR /app

# 安装系统依赖（sharp 需要）
RUN apk add --no-cache vips-dev build-base python3 curl

# 复制依赖文件
COPY package.json package-lock.json* ./

# 安装依赖
RUN npm ci --production && npm cache clean --force

# 复制源码
COPY . .

# 从 builder 阶段复制构建好的 admin 前端
COPY --from=builder /app/admin/dist ./admin/dist

# 生成 Prisma Client
RUN npx prisma generate --schema=src/database/prisma/schema.prisma

# 创建必要目录
RUN mkdir -p data uploads plugins logs && chmod 777 uploads data

# 非 root 用户运行
RUN addgroup -g 1001 -S appgroup && \
    adduser -S appuser -u 1001 -G appgroup && \
    chown -R appuser:appgroup /app
USER appuser

# 健康检查
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -f http://localhost:3000/ || exit 1

EXPOSE 3000

ENV NODE_ENV=production
ENV PORT=3000

CMD ["node", "src/app.js"]

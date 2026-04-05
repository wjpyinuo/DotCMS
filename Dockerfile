# 生产环境
FROM node:20-alpine

WORKDIR /app

# 安装系统依赖（sharp 需要）
RUN apk add --no-cache vips-dev build-base python3

# 复制依赖文件
COPY package.json package-lock.json* ./

# 安装依赖
RUN npm ci --production && npm cache clean --force

# 复制源码
COPY . .

# 生成 Prisma Client
RUN npx prisma generate --schema=src/database/prisma/schema.prisma

# 创建必要目录
RUN mkdir -p uploads plugins && chmod 777 uploads

# 健康检查
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q --spider http://localhost:3000/ || exit 1

EXPOSE 3000

ENV NODE_ENV=production
ENV PORT=3000

CMD ["node", "src/app.js"]

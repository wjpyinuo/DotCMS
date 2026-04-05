// Prisma Client 单例 — 全局共享，避免连接泄漏
import { PrismaClient } from '@prisma/client';

let prisma;

if (process.env.NODE_ENV === 'production') {
  prisma = new PrismaClient();
} else {
  // 开发环境使用 globalThis 缓存，避免热重载时创建多个实例
  if (!globalThis.__prisma) {
    globalThis.__prisma = new PrismaClient({
      log: ['warn', 'error'],
    });
  }
  prisma = globalThis.__prisma;
}

export default prisma;

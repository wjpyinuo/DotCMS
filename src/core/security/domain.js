// 域名绑定守卫
import { PrismaClient } from '@prisma/client';

let prisma;
function getPrisma() {
  if (!prisma) prisma = new PrismaClient();
  return prisma;
}

/**
 * 检查当前域名是否被授权
 * 如果没有绑定任何域名，则放行（初始状态）
 */
export async function domainGuard(hostname) {
  try {
    const db = getPrisma();
    const bindings = await db.domainBinding.findMany({
      where: { isActive: true },
    });

    // 没有绑定任何域名 → 放行
    if (bindings.length === 0) return true;

    // 检查是否匹配
    return bindings.some(b => {
      if (b.domain.startsWith('*.')) {
        // 通配符匹配 *.example.com
        const suffix = b.domain.slice(1); // .example.com
        return hostname.endsWith(suffix);
      }
      return b.domain === hostname;
    });
  } catch {
    return true; // 出错时放行，避免锁死
  }
}

/**
 * 添加域名绑定
 */
export async function addDomain(domain, isMain = false) {
  const db = getPrisma();
  return db.domainBinding.create({
    data: { domain, isMain },
  });
}

/**
 * 移除域名绑定
 */
export async function removeDomain(id) {
  const db = getPrisma();
  return db.domainBinding.delete({ where: { id } });
}

/**
 * 获取所有绑定域名
 */
export async function getDomains() {
  const db = getPrisma();
  return db.domainBinding.findMany({ orderBy: { createdAt: 'desc' } });
}

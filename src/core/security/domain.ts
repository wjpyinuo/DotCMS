// 域名绑定守卫
import prisma from '../../database/prisma/client.js';

/**
 * 检查当前域名是否被授权
 * 如果没有绑定任何域名，则放行（初始状态）
 */
export async function domainGuard(hostname: string): Promise<boolean> {
  try {
    const bindings = await prisma.domainBinding.findMany({
      where: { isActive: true },
    });

    // 没有绑定任何域名 → 放行
    if (bindings.length === 0) return true;

    // 检查是否匹配
    return bindings.some((b) => {
      if (b.domain.startsWith('*.')) {
        // 通配符匹配 *.example.com
        const suffix = b.domain.slice(1); // .example.com
        return hostname.endsWith(suffix);
      }
      return b.domain === hostname;
    });
  } catch {
    return false; // 出错时拒绝访问（fail-closed）
  }
}

/**
 * 添加域名绑定
 */
export async function addDomain(domain: string, isMain: boolean = false) {
  return prisma.domainBinding.create({
    data: { domain, isMain },
  });
}

/**
 * 移除域名绑定
 */
export async function removeDomain(id: string) {
  return prisma.domainBinding.delete({ where: { id } });
}

/**
 * 获取所有绑定域名
 */
export async function getDomains() {
  return prisma.domainBinding.findMany({ orderBy: { createdAt: 'desc' } });
}

/**
 * IP 黑名单插件
 *
 * 基于 IP 地址的访问控制。
 */
import type { DotPlugin, PluginContext } from '@dotcms/shared'

const blockedIPs = new Set<string>()

export default {
  manifest: {
    name: 'ip-block',
    version: '1.0.0',
    description: 'IP 黑名单访问控制',
    engines: { dotcms: '>=4.0.0' },
  },

  async install(ctx: PluginContext) {
    // 从环境变量加载黑名单
    const envList = process.env.BLOCKED_IPS || ''
    for (const ip of envList.split(',').map(s => s.trim()).filter(Boolean)) {
      blockedIPs.add(ip)
    }

    ctx.hook('request.start', 'ip-block', async (data: any) => {
      const ip = data.ip || ''
      if (blockedIPs.has(ip)) {
        ctx.logger.warn(`[IP-Block] 拦截请求: ${ip}`)
        throw new Error('Forbidden')
      }
      return data
    }, 10) // 高优先级

    ctx.logger.info(`[IP-Block] 已加载 — ${blockedIPs.size} 个被封禁 IP`)
  },
} satisfies DotPlugin

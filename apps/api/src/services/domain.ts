import { logger } from '../utils/logger'

const domainCache = new Map<string, { allowed: boolean; at: number }>()
const TTL = 5 * 60 * 1000

export async function checkDomain(hostname: string): Promise<boolean> {
  const cached = domainCache.get(hostname)
  if (cached && Date.now() - cached.at < TTL) return cached.allowed

  // 未启用域名绑定时全部放行
  const enabled = process.env.DOMAIN_BINDING === '1'
  if (!enabled) return true

  const allowed = (process.env.ALLOWED_DOMAINS || '').split(',').map(s => s.trim()).includes(hostname)
  domainCache.set(hostname, { allowed, at: Date.now() })
  return allowed
}

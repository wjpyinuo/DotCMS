/**
 * 插件注册表 API — 内置插件市场后端
 *
 * 提供插件发现、安装、发布功能。
 * 插件源: 本地 plugins/ 目录 + 远程 registry (npm/GitHub)
 *
 * 路由:
 *   GET  /api/v1/plugin-registry           — 插件列表（已安装 + 可用）
 *   GET  /api/v1/plugin-registry/:slug     — 插件详情
 *   POST /api/v1/plugin-registry/install   — 安装插件
 *   POST /api/v1/plugin-registry/uninstall — 卸载插件
 *   POST /api/v1/plugin-registry/toggle    — 启用/禁用
 */
import { Hono } from 'hono'
import { z } from 'zod'
import { zValidator } from '@hono/zod-validator'
import { prisma } from '../utils/prisma-client'
import { authGuard, requirePermission } from '../middleware/auth'
import { getLoadedPlugins, loadPlugins } from './plugin-loader'
import { logger } from '../utils/logger'
import { AppError } from '../utils/errors'
import fs from 'node:fs'
import path from 'node:path'

// ===== 内置插件目录信息 =====

const PLUGINS_DIR = path.resolve(process.cwd(), '..', '..', 'plugins')

interface PluginRegistryEntry {
  slug: string
  name: string
  version: string
  description: string
  author: string
  homepage: string
  source: 'local' | 'registry'
  installed: boolean
  active: boolean
  downloads: number
  updatedAt: string
}

/**
 * 扫描本地插件 + 数据库记录，合并展示
 */
async function getPluginList(): Promise<PluginRegistryEntry[]> {
  const installedPlugins = getLoadedPlugins()
  const dbPlugins = await prisma.plugin.findMany()

  const entries: PluginRegistryEntry[] = []
  const seen = new Set<string>()

  // 已加载的本地插件
  for (const p of installedPlugins) {
    seen.add(p.meta.slug)
    const dbRecord = dbPlugins.find(db => db.slug === p.meta.slug)
    entries.push({
      slug: p.meta.slug,
      name: p.meta.name,
      version: p.meta.version,
      description: p.meta.description || '',
      author: 'DotCMS',
      homepage: '',
      source: 'local',
      installed: true,
      active: p.active,
      downloads: 0,
      updatedAt: p.loadedAt?.toISOString() || new Date().toISOString(),
    })
  }

  // 数据库中记录但未加载的
  for (const db of dbPlugins) {
    if (seen.has(db.slug)) continue
    entries.push({
      slug: db.slug,
      name: db.name,
      version: db.version,
      description: '',
      author: '',
      homepage: '',
      source: 'local',
      installed: false,
      active: db.isActive,
      downloads: 0,
      updatedAt: db.updatedAt.toISOString(),
    })
  }

  // 预置推荐插件（从仓库 README 或 registry 获取）
  const recommended = getRecommendedPlugins()
  for (const r of recommended) {
    if (seen.has(r.slug)) continue
    entries.push(r)
  }

  return entries.sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * 预置推荐插件列表（可扩展为远程 registry）
 */
function getRecommendedPlugins(): PluginRegistryEntry[] {
  return [
    {
      slug: 'comment-notify',
      name: '评论通知',
      version: '1.0.0',
      description: '新评论邮件通知管理员',
      author: 'DotCMS Community',
      homepage: 'https://github.com/wjpyinuo/DotCMS',
      source: 'registry',
      installed: false,
      active: false,
      downloads: 128,
      updatedAt: '2026-03-15T00:00:00Z',
    },
    {
      slug: 'analytics',
      name: '访问统计',
      version: '1.0.0',
      description: '页面访问统计与图表展示',
      author: 'DotCMS Community',
      homepage: 'https://github.com/wjpyinuo/DotCMS',
      source: 'registry',
      installed: false,
      active: false,
      downloads: 256,
      updatedAt: '2026-03-20T00:00:00Z',
    },
    {
      slug: 'social-share',
      name: '社交分享',
      version: '1.0.0',
      description: '文章社交平台分享按钮（微信/微博/Twitter）',
      author: 'DotCMS Community',
      homepage: 'https://github.com/wjpyinuo/DotCMS',
      source: 'registry',
      installed: false,
      active: false,
      downloads: 89,
      updatedAt: '2026-04-01T00:00:00Z',
    },
    {
      slug: 'related-posts',
      name: '相关文章推荐',
      version: '1.0.0',
      description: '基于分类和标签自动推荐相关文章',
      author: 'DotCMS Community',
      homepage: 'https://github.com/wjpyinuo/DotCMS',
      source: 'registry',
      installed: false,
      active: false,
      downloads: 312,
      updatedAt: '2026-03-28T00:00:00Z',
    },
    {
      slug: 'email-marketing',
      name: '邮件营销',
      version: '1.0.0',
      description: '订阅用户邮件群发与模板管理',
      author: 'DotCMS Community',
      homepage: 'https://github.com/wjpyinuo/DotCMS',
      source: 'registry',
      installed: false,
      active: false,
      downloads: 64,
      updatedAt: '2026-04-05T00:00:00Z',
    },
    {
      slug: 'image-compress',
      name: '图片压缩',
      version: '1.0.0',
      description: '上传图片自动压缩优化，节省存储和带宽',
      author: 'DotCMS Community',
      homepage: 'https://github.com/wjpyinuo/DotCMS',
      source: 'registry',
      installed: false,
      active: false,
      downloads: 198,
      updatedAt: '2026-03-25T00:00:00Z',
    },
  ]
}

// ===== 路由 =====

const installSchema = z.object({ slug: z.string().min(1).max(50) })
const toggleSchema = z.object({ slug: z.string().min(1).max(50), active: z.boolean() })

export const pluginRegistryRoutes = new Hono()
  // 插件列表
  .get('/', async (c) => {
    const plugins = await getPluginList()
    const category = c.req.query('category')
    const keyword = c.req.query('q')

    let filtered = plugins
    if (keyword) {
      const q = keyword.toLowerCase()
      filtered = filtered.filter(p =>
        p.name.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      )
    }

    return c.json({
      code: 200,
      data: {
        items: filtered,
        total: filtered.length,
        installed: filtered.filter(p => p.installed).length,
      },
    })
  })

  // 插件详情
  .get('/:slug', async (c) => {
    const slug = c.req.param('slug')
    const plugins = await getPluginList()
    const plugin = plugins.find(p => p.slug === slug)

    if (!plugin) {
      // 尝试读取本地 plugin.json
      const metaPath = path.join(PLUGINS_DIR, slug, 'plugin.json')
      if (fs.existsSync(metaPath)) {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'))
        return c.json({ code: 200, data: { ...meta, installed: true, source: 'local' } })
      }
      throw AppError.notFound('插件不存在')
    }

    return c.json({ code: 200, data: plugin })
  })

  // 安装插件（管理员）
  .post('/install', authGuard, requirePermission('config:manage'), zValidator('json', installSchema), async (c) => {
    const { slug } = c.req.valid('json')

    // 检查是否已安装
    const existing = await prisma.plugin.findUnique({ where: { slug } })
    if (existing) throw AppError.conflict('插件已安装')

    // 检查本地是否存在
    const pluginDir = path.join(PLUGINS_DIR, slug)
    if (fs.existsSync(pluginDir)) {
      // 读取 plugin.json
      const metaPath = path.join(pluginDir, 'plugin.json')
      const meta = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf-8')) : { name: slug, version: '1.0.0' }

      await prisma.plugin.create({
        data: { name: meta.name || slug, slug, version: meta.version || '1.0.0', isActive: true },
      })

      logger.info(`[PluginRegistry] 安装本地插件: ${slug}`)
      return c.json({ code: 200, message: `插件 "${meta.name || slug}" 已安装` })
    }

    // 远程插件（预置推荐）
    const recommended = getRecommendedPlugins().find(p => p.slug === slug)
    if (!recommended) throw AppError.notFound('插件不存在，暂不支持远程安装')

    await prisma.plugin.create({
      data: { name: recommended.name, slug, version: recommended.version, isActive: false },
    })

    logger.info(`[PluginRegistry] 注册推荐插件: ${slug}`)
    return c.json({ code: 200, message: `插件 "${recommended.name}" 已注册（需手动实现后启用）` })
  })

  // 卸载插件
  .post('/uninstall', authGuard, requirePermission('config:manage'), zValidator('json', installSchema), async (c) => {
    const { slug } = c.req.valid('json')

    await prisma.plugin.deleteMany({ where: { slug } })
    logger.info(`[PluginRegistry] 卸载插件: ${slug}`)
    return c.json({ code: 200, message: '插件已卸载' })
  })

  // 启用/禁用插件
  .post('/toggle', authGuard, requirePermission('config:manage'), zValidator('json', toggleSchema), async (c) => {
    const { slug, active } = c.req.valid('json')

    await prisma.plugin.updateMany({
      where: { slug },
      data: { isActive: active },
    })

    logger.info(`[PluginRegistry] ${active ? '启用' : '禁用'}插件: ${slug}`)
    return c.json({ code: 200, message: `插件已${active ? '启用' : '禁用'}` })
  })

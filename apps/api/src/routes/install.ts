/**
 * DotCMS v3 安装向导
 *
 * 安全、可靠、专业、智能、稳定的首次部署流程
 *
 * 流程: 环境预检 → 数据库连接 → 创建管理员 → 初始化配置 → 写入锁文件
 * 安全: 输入校验 + 密码强度 + 限流 + 事务 + 安装锁
 */
import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import bcrypt from 'bcrypt'
import fs from 'node:fs'
import path from 'node:path'
import { logger } from '../utils/logger'
import { AppError } from '../utils/errors'
import { strictRateLimiter } from '../middleware/rate-limit'

const LOCK_FILE = path.resolve(process.cwd(), '.install.lock')

// ========== 校验 Schema ==========

const setupSchema = z.object({
  username: z.string()
    .min(3, '用户名至少 3 个字符')
    .max(50, '用户名最多 50 个字符')
    .regex(/^[a-zA-Z0-9_]+$/, '用户名只能包含字母、数字和下划线'),
  password: z.string()
    .min(8, '密码至少 8 个字符')
    .max(128, '密码最多 128 个字符')
    .regex(/[A-Z]/, '密码需包含至少一个大写字母')
    .regex(/[a-z]/, '密码需包含至少一个小写字母')
    .regex(/[0-9]/, '密码需包含至少一个数字'),
  confirmPassword: z.string(),
  email: z.string().email('邮箱格式不正确').optional().or(z.literal('')),
  siteName: z.string().min(1, '站点名称不能为空').max(100, '站点名称最多 100 个字符'),
  timezone: z.string().default('Asia/Shanghai'),
  language: z.string().default('zh-CN'),
}).refine(data => data.password === data.confirmPassword, {
  message: '两次密码不一致',
  path: ['confirmPassword'],
})

// ========== 工具函数 ==========

function isInstalled(): boolean {
  return fs.existsSync(LOCK_FILE)
}

function writeLockFile(meta: Record<string, unknown>) {
  fs.writeFileSync(LOCK_FILE, JSON.stringify({
    installedAt: new Date().toISOString(),
    version: '3.0.0',
    ...meta,
  }, null, 2))
}

function checkEnvironment(): { ok: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []

  // 必需项
  if (!process.env.DATABASE_URL) {
    errors.push('DATABASE_URL 未设置')
  }

  const jwtSecret = process.env.JWT_SECRET || ''
  if (!jwtSecret) {
    errors.push('JWT_SECRET 未设置')
  } else if (jwtSecret.length < 32) {
    errors.push('JWT_SECRET 长度不足（需 ≥32 字符）')
  } else if (/^(change|secret|password|123456|default|test)/i.test(jwtSecret)) {
    errors.push('JWT_SECRET 不应使用常见弱密码')
  }

  const encKey = process.env.ENCRYPTION_KEY || ''
  if (!encKey) {
    errors.push('ENCRYPTION_KEY 未设置')
  } else if (encKey.length < 32) {
    errors.push('ENCRYPTION_KEY 长度不足（需 ≥32 字符）')
  }

  // 建议项
  if (!process.env.REDIS_URL) {
    warnings.push('REDIS_URL 未配置，将使用内存缓存（单实例适用）')
  }
  if (!process.env.SMTP_HOST) {
    warnings.push('SMTP 未配置，邮件功能将不可用')
  }
  if (process.env.NODE_ENV !== 'production') {
    warnings.push('当前为开发环境，生产部署请设置 NODE_ENV=production')
  }

  return { ok: errors.length === 0, errors, warnings }
}

async function testDatabaseConnection(): Promise<{ ok: boolean; message: string; latency?: number }> {
  try {
    const start = Date.now()
    const { prisma } = await import('@dotcms/db')
    await prisma.$queryRaw`SELECT 1`
    const latency = Date.now() - start
    return { ok: true, message: `数据库连接正常 (${latency}ms)`, latency }
  } catch (err: any) {
    const msg = err.message || String(err)
    if (msg.includes('ECONNREFUSED')) return { ok: false, message: '数据库连接被拒绝，请检查地址和端口' }
    if (msg.includes('Access denied')) return { ok: false, message: '数据库认证失败，请检查用户名和密码' }
    if (msg.includes('Unknown database')) return { ok: false, message: '数据库不存在，请先创建数据库' }
    return { ok: false, message: `数据库连接失败: ${msg}` }
  }
}

// ========== 路由 ==========

export const installRoutes = new Hono()
  // 状态检查 — 多步预检
  .get('/check', async (c) => {
    // 1. 安装锁
    if (isInstalled()) {
      return c.json({ code: 200, data: { installed: true, lockedAt: JSON.parse(fs.readFileSync(LOCK_FILE, 'utf-8')).installedAt } })
    }

    // 2. 环境检查
    const env = checkEnvironment()

    // 3. 数据库连接
    const db = await testDatabaseConnection()

    // 4. 检查是否已有用户（可能通过 seed 创建过）
    let hasUsers = false
    if (db.ok) {
      try {
        const { prisma } = await import('@dotcms/db')
        hasUsers = (await prisma.user.count()) > 0
      } catch { /* 忽略 */ }
    }

    return c.json({
      code: 200,
      data: {
        installed: hasUsers,
        environment: { ok: env.ok, errors: env.errors, warnings: env.warnings },
        database: db,
      },
    })
  })

  // 执行安装 — 限流 + 校验 + 事务
  .post('/setup', strictRateLimiter(), zValidator('json', setupSchema), async (c) => {
    // 1. 锁文件检查
    if (isInstalled()) {
      throw AppError.conflict('系统已安装，如需重新安装请删除 .install.lock 文件')
    }

    // 2. 环境检查
    const env = checkEnvironment()
    if (!env.ok) {
      return c.json({ code: 400, message: '环境配置不满足', errors: env.errors }, 400)
    }

    // 3. 数据库检查
    const db = await testDatabaseConnection()
    if (!db.ok) {
      return c.json({ code: 400, message: db.message }, 400)
    }

    // 4. 检查是否已有用户
    const { prisma } = await import('@dotcms/db')
    const existingUsers = await prisma.user.count()
    if (existingUsers > 0) {
      throw AppError.conflict('数据库中已存在用户，系统可能已安装')
    }

    const body = c.req.valid('json')

    // 5. 事务内执行初始化
    try {
      const hashedPassword = await bcrypt.hash(body.password, 12)

      // 使用交互式事务确保原子性
      await prisma.$transaction(async (tx) => {
        // 5a. 创建角色
        const adminRole = await tx.role.create({
          data: { name: '超级管理员', slug: 'super-admin', permissions: JSON.stringify(['*']), isSystem: true },
        })

        await tx.role.create({
          data: { name: '普通会员', slug: 'member', permissions: '[]' },
        })

        await tx.role.create({
          data: {
            name: '编辑', slug: 'editor',
            permissions: JSON.stringify(['article:*', 'page:*', 'category:*', 'tag:*', 'media:*', 'comment:*']),
          },
        })

        // 5b. 创建管理员
        await tx.user.create({
          data: {
            username: body.username,
            password: hashedPassword,
            nickname: '管理员',
            email: body.email || '',
            roleId: adminRole.id,
          },
        })

        // 5c. 初始化系统配置
        const configs = [
          ['site.name', body.siteName, 'site'],
          ['site.timezone', body.timezone, 'site'],
          ['site.language', body.language, 'site'],
          ['theme.active', 'default', 'theme'],
          ['member.enable_register', '1', 'member'],
          ['member.default_role', 'member', 'member'],
          ['seo.title_suffix', ` - ${body.siteName}`, 'seo'],
          ['seo.enable_sitemap', '1', 'seo'],
          ['seo.enable_robots', '1', 'seo'],
        ]

        for (const [key, value, group] of configs) {
          await tx.systemConfig.create({ data: { key, value: String(value), group: String(group) } })
        }

        // 5d. 创建默认导航
        await tx.navigation.create({
          data: {
            name: '顶部导航', location: 'header',
            items: JSON.stringify([
              { label: '首页', url: '/' },
              { label: '文章', url: '/articles' },
              { label: '产品', url: '/products' },
              { label: '关于我们', url: '/pages/about' },
              { label: '联系我们', url: '/pages/contact' },
            ]),
          },
        })

        await tx.navigation.create({
          data: {
            name: '底部导航', location: 'footer',
            items: JSON.stringify([
              { label: '首页', url: '/' },
              { label: '隐私政策', url: '/pages/privacy' },
              { label: '服务条款', url: '/pages/terms' },
            ]),
          },
        })

        // 5e. 创建默认分类
        await tx.category.create({ data: { name: '未分类', slug: 'uncategorized', type: 'article' } })
        await tx.category.create({ data: { name: '默认', slug: 'default', type: 'product' } })

        // 5f. 创建示例数据
        const admin = await tx.user.findFirst({ where: { username: body.username } })
        await tx.article.create({
          data: {
            title: `欢迎使用 ${body.siteName}`,
            slug: 'welcome',
            excerpt: '这是您的第一篇文章，编辑或删除后开始创作吧！',
            content: `<h2>欢迎使用 ${body.siteName}</h2><p>这是一套企业级智能建站系统，开始创建您的内容吧。</p>`,
            status: 1, isTop: true,
            categoryId: (await tx.category.findFirst({ where: { slug: 'uncategorized' } }))?.id,
            authorId: admin!.id,
          },
        })

        await tx.page.createMany({
          data: [
            { title: '关于我们', slug: 'about', content: '<h2>关于我们</h2><p>在这里填写公司介绍。</p>', status: 1 },
            { title: '联系我们', slug: 'contact', content: '<h2>联系我们</h2><p>在这里填写联系方式。</p>', status: 1 },
            { title: '隐私政策', slug: 'privacy', content: '<h2>隐私政策</h2>', status: 1 },
            { title: '服务条款', slug: 'terms', content: '<h2>服务条款</h2>', status: 1 },
          ],
        })
      })

      // 6. 写入安装锁
      writeLockFile({
        username: body.username,
        siteName: body.siteName,
        database: process.env.DATABASE_URL?.replace(/:[^@]+@/, ':***@'), // 脱敏
      })

      logger.info(`[Install] 系统安装完成 — 管理员: ${body.username}，站点: ${body.siteName}`)

      return c.json({
        code: 200,
        message: '安装成功',
        data: {
          adminUrl: '/admin',
          siteUrl: '/',
          username: body.username,
        },
      })
    } catch (err: any) {
      logger.error('[Install] 安装失败:', err)

      // 回滚：如果锁文件已写入则删除
      if (fs.existsSync(LOCK_FILE)) fs.unlinkSync(LOCK_FILE)

      if (err.code === 'P2002') {
        throw AppError.conflict('用户名已存在')
      }
      throw AppError.internal(`安装失败: ${err.message}`)
    }
  })

  // 卸载锁（仅开发环境）
  .delete('/lock', async (c) => {
    if (process.env.NODE_ENV === 'production') {
      throw AppError.forbidden('生产环境不允许此操作')
    }
    if (fs.existsSync(LOCK_FILE)) {
      fs.unlinkSync(LOCK_FILE)
      return c.json({ code: 200, message: '安装锁已删除' })
    }
    return c.json({ code: 200, message: '安装锁不存在' })
  })

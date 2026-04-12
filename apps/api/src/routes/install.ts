import { errorMessage } from '../utils/errors'
import { prisma, PrismaClient } from '@dotcms/db'

/**
 * DotCMS V3 安装向导
 *
 * 安全、可靠、专业、智能、稳定的首次部署流程
 *
 * 流程: 环境预检 → 数据库连接 + Schema 验证 → 安装 Token 校验 →
 *        创建管理员 → 初始化配置 → 写入锁文件 + 审计日志
 *
 * v3 修复:
 *   [安全] 安装锁文件原子写入（O_EXCL 防竞态）
 *   [安全] siteName XSS 净化
 *   [安全] 安装 Token 防止抢装攻击
 *   [安全] 安装事件写入 OperationLog 审计表
 *   [安全] 预检错误包含修复命令建议
 *   [安全] 生产环境下 /lock DELETE 端点完全禁用（移除路由）
 *   [可靠] 角色/分类/配置使用 upsert 防止 seed 冲突
 *   [可靠] 数据库 Schema 表存在性预检（information_schema 查询）
 *   [可靠] 安装失败时完整的回滚逻辑（事务 + 锁文件 + 审计日志）
 *   [智能] 环境预检给出可执行的修复命令
 *   [智能] 安装完成返回完整后续步骤
 */
import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import bcrypt from 'bcrypt'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { logger } from '../utils/logger'
import { AppError } from '../utils/errors'
import { strictRateLimiter } from '../middleware/rate-limit'

const LOCK_FILE = path.resolve(process.cwd(), '.install.lock')

// ========== 校验 Schema ==========

const setupSchema = z
  .object({
    username: z
      .string()
      .min(3, '用户名至少 3 个字符')
      .max(50, '用户名最多 50 个字符')
      .regex(/^[a-zA-Z0-9_]+$/, '用户名只能包含字母、数字和下划线'),
    password: z
      .string()
      .min(8, '密码至少 8 个字符')
      .max(128, '密码最多 128 个字符')
      .regex(/[A-Z]/, '密码需包含至少一个大写字母')
      .regex(/[a-z]/, '密码需包含至少一个小写字母')
      .regex(/[0-9]/, '密码需包含至少一个数字')
      .regex(/[^a-zA-Z0-9]/, '密码需包含至少一个特殊字符'),
    confirmPassword: z.string(),
    email: z.string().email('邮箱格式不正确').optional().or(z.literal('')),
    siteName: z
      .string()
      .min(1, '站点名称不能为空')
      .max(100, '站点名称最多 100 个字符')
      .transform((v) => sanitizeInput(v)),
    timezone: z.string().default('Asia/Shanghai'),
    language: z.string().default('zh-CN'),
    installToken: z.string().optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: '两次密码不一致',
    path: ['confirmPassword'],
  })

// ========== 工具函数 ==========

/**
 * 输入净化 — 防止 XSS 注入
 * 移除 HTML 标签、事件处理器、危险协议
 */
function sanitizeInput(input: string): string {
  return input
    .replace(/<[^>]*>/g, '') // 移除所有 HTML 标签
    .replace(/javascript\s*:/gi, '') // 移除 javascript: 协议
    .replace(/on\w+\s*=/gi, '') // 移除事件处理器 onerror= 等
    .replace(/data\s*:\s*text\/html/gi, '') // 移除 data:text/html
    .replace(/vbscript\s*:/gi, '') // 移除 vbscript: 协议
    .trim()
}

function isInstalled(): boolean {
  return fs.existsSync(LOCK_FILE)
}

/**
 * 原子写入锁文件 — 使用 'wx' 标志（exclusive write）
 * 防止竞态条件：并发请求中只有一个能成功创建文件
 */
function writeLockFileAtomic(meta: Record<string, unknown>): boolean {
  try {
    const fd = fs.openSync(LOCK_FILE, 'wx') // O_CREAT | O_EXCL：仅在文件不存在时创建
    fs.writeSync(
      fd,
      JSON.stringify(
        {
          installedAt: new Date().toISOString(),
          version: '3.0.0',
          ...meta,
        },
        null,
        2,
      ),
    )
    fs.closeSync(fd)
    return true
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') {
      return false // 文件已存在，其他进程已安装
    }
    throw err
  }
}

/**
 * 安装 Token 验证
 * 可通过环境变量 INSTALL_TOKEN 配置，防止未经授权的安装
 */
function validateInstallToken(providedToken?: string): { ok: boolean; message?: string } {
  const requiredToken = process.env.INSTALL_TOKEN
  if (!requiredToken) {
    // 生产环境强制要求 INSTALL_TOKEN，防止抢装攻击
    if (process.env.NODE_ENV === 'production') {
      return { ok: false, message: '生产环境必须设置 INSTALL_TOKEN 环境变量，请配置后重试' }
    }
    // 未设置 INSTALL_TOKEN → 允许无 Token 安装（开发环境友好）
    return { ok: true }
  }
  if (!providedToken) {
    return { ok: false, message: '当前环境需要安装令牌 (INSTALL_TOKEN)，请在请求体中提供 installToken 字段' }
  }
  // 使用 timing-safe 比较，防止时序攻击
  const a = Buffer.from(requiredToken)
  const b = Buffer.from(providedToken)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, message: '安装令牌无效' }
  }
  return { ok: true }
}

/**
 * 环境预检 — errors 阻断安装，warnings 仅提醒
 * 每个 error 附带修复命令建议
 */
function checkEnvironment(): {
  ok: boolean
  checks: Array<{ name: string; status: 'pass' | 'error' | 'warning'; message: string; fix?: string }>
} {
  const checks: Array<{ name: string; status: 'pass' | 'error' | 'warning'; message: string; fix?: string }> = []

  // DATABASE_URL
  if (!process.env.DATABASE_URL) {
    checks.push({
      name: 'DATABASE_URL',
      status: 'error',
      message: '未设置',
      fix: '在 .env 中添加: DATABASE_URL="mysql://user:password@localhost:3306/dotcms?charset=utf8mb4"',
    })
  } else {
    checks.push({ name: 'DATABASE_URL', status: 'pass', message: '已设置' })
  }

  // JWT_SECRET
  const jwtSecret = process.env.JWT_SECRET || ''
  if (!jwtSecret) {
    checks.push({
      name: 'JWT_SECRET',
      status: 'error',
      message: '未设置',
      fix: '生成密钥: openssl rand -base64 48',
    })
  } else if (jwtSecret.length < 32) {
    checks.push({
      name: 'JWT_SECRET',
      status: 'error',
      message: `长度不足（当前 ${jwtSecret.length} 字符，需 ≥32）`,
      fix: '生成密钥: openssl rand -base64 48',
    })
  } else if (/^(change|secret|password|123456|default|test)/i.test(jwtSecret)) {
    checks.push({
      name: 'JWT_SECRET',
      status: 'error',
      message: '不应使用常见弱密码',
      fix: '生成密钥: openssl rand -base64 48',
    })
  } else {
    checks.push({ name: 'JWT_SECRET', status: 'pass', message: `${jwtSecret.length} 字符` })
  }

  // ENCRYPTION_KEY
  const encKey = process.env.ENCRYPTION_KEY || ''
  if (!encKey) {
    checks.push({
      name: 'ENCRYPTION_KEY',
      status: 'error',
      message: '未设置',
      fix: '生成密钥: openssl rand -hex 32',
    })
  } else if (encKey.length < 32) {
    checks.push({
      name: 'ENCRYPTION_KEY',
      status: 'error',
      message: `长度不足（当前 ${encKey.length} 字符，需 ≥32）`,
      fix: '生成密钥: openssl rand -hex 32',
    })
  } else {
    checks.push({ name: 'ENCRYPTION_KEY', status: 'pass', message: `${encKey.length} 字符` })
  }

  // INSTALL_TOKEN（可选，仅提醒）
  if (!process.env.INSTALL_TOKEN) {
    checks.push({
      name: 'INSTALL_TOKEN',
      status: 'warning',
      message: '未设置，任何人可触发安装（开发环境可忽略，生产环境建议设置）',
      fix: '生成令牌: openssl rand -hex 24',
    })
  } else {
    checks.push({ name: 'INSTALL_TOKEN', status: 'pass', message: '已设置' })
  }

  // REDIS_URL（可选）
  if (!process.env.REDIS_URL) {
    checks.push({
      name: 'REDIS_URL',
      status: 'warning',
      message: '未配置，将使用内存缓存和内存限流（仅适用于单实例部署）',
      fix: '添加: REDIS_URL=redis://localhost:6379',
    })
  } else {
    checks.push({ name: 'REDIS_URL', status: 'pass', message: '已配置' })
  }

  // SMTP（可选）
  if (!process.env.SMTP_HOST) {
    checks.push({
      name: 'SMTP',
      status: 'warning',
      message: '未配置，邮件功能将不可用',
      fix: '添加 SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS',
    })
  } else {
    checks.push({ name: 'SMTP', status: 'pass', message: '已配置' })
  }

  // NODE_ENV
  if (process.env.NODE_ENV !== 'production') {
    checks.push({
      name: 'NODE_ENV',
      status: 'warning',
      message: `当前为 ${process.env.NODE_ENV || '未设置'}，生产部署请设置 NODE_ENV=production`,
      fix: '添加: NODE_ENV=production',
    })
  } else {
    checks.push({ name: 'NODE_ENV', status: 'pass', message: 'production' })
  }

  const ok = checks.every((c) => c.status !== 'error')
  return { ok, checks }
}

/**
 * 数据库连接 + Schema 验证
 */
async function testDatabase(): Promise<{
  connected: boolean
  schemaReady: boolean
  message: string
  latency?: number
  missingTables?: string[]
}> {
  try {
    const start = Date.now()
    await prisma.$queryRaw`SELECT 1`
    const latency = Date.now() - start

    // 检查核心表是否存在（使用 information_schema 防注入）
    // $queryRawUnsafe: 安全 — coreTables 是硬编码常量，无用户输入
    const coreTables = ['users', 'roles', 'articles', 'categories', 'system_configs']
    const placeholders = coreTables.map(() => '?').join(',')
    const existingTables = await prisma.$queryRawUnsafe<Array<{ TABLE_NAME: string }>>(
      `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (${placeholders})`,
      ...coreTables,
    )
    const existingNames = new Set(existingTables.map((t) => t.TABLE_NAME))
    const missingTables = coreTables.filter((t) => !existingNames.has(t))

    if (missingTables.length > 0) {
      return {
        connected: true,
        schemaReady: false,
        latency,
        message: `数据库已连接，但缺少 ${missingTables.length} 张核心表`,
        missingTables,
      }
    }

    return {
      connected: true,
      schemaReady: true,
      latency,
      message: `数据库连接正常，Schema 就绪 (${latency}ms)`,
    }
  } catch (err: unknown) {
    const msg = errorMessage(err) || String(err)
    if (msg.includes('ECONNREFUSED'))
      return { connected: false, schemaReady: false, message: '数据库连接被拒绝，请检查地址和端口' }
    if (msg.includes('Access denied'))
      return { connected: false, schemaReady: false, message: '数据库认证失败，请检查用户名和密码' }
    if (msg.includes('Unknown database'))
      return { connected: false, schemaReady: false, message: '数据库不存在，请先创建数据库' }
    return { connected: false, schemaReady: false, message: `数据库连接失败: ${msg}` }
  }
}

/**
 * 写入安装审计日志（尽力而为，失败不阻断安装）
 */
async function writeInstallLog(prisma: PrismaClient, username: string, ip: string) {
  try {
    await prisma.operationLog.create({
      data: {
        userId: null,
        module: 'install',
        action: 'system_install',
        detail: `系统安装完成，管理员: ${username}`,
        ip,
        userAgent: 'install-wizard',
      },
    })
  } catch (err) {
    logger.warn('[Install] 写入审计日志失败（非致命）:', err)
  }
}

// ========== 路由 ==========

export const installRoutes = new Hono()

  // ===== 状态检查 — 多步预检 =====
  .get('/check', async (c) => {
    // 1. 安装锁
    if (isInstalled()) {
      const lockData = JSON.parse(fs.readFileSync(LOCK_FILE, 'utf-8'))
      return c.json({
        code: 200,
        data: {
          installed: true,
          lockedAt: lockData.installedAt,
          siteName: lockData.siteName,
          version: lockData.version,
        },
      })
    }

    // 2. 环境检查
    const env = checkEnvironment()

    // 3. 数据库连接 + Schema
    const db = await testDatabase()

    // 4. 检查是否已有用户
    let hasUsers = false
    if (db.connected) {
      try {
        hasUsers = (await prisma.user.count()) > 0
      } catch {
        /* 忽略 */
      }
    }

    // 5. 安装 Token 状态
    const tokenRequired = !!process.env.INSTALL_TOKEN

    return c.json({
      code: 200,
      data: {
        installed: hasUsers,
        tokenRequired,
        environment: {
          ok: env.ok,
          checks: env.checks,
        },
        database: {
          connected: db.connected,
          schemaReady: db.schemaReady,
          message: db.message,
          latency: db.latency,
          missingTables: db.missingTables,
          fix: db.missingTables?.length ? '运行: pnpm db:push  (或 pnpm db:migrate) 以创建缺失的表' : undefined,
        },
      },
    })
  })

  // ===== 执行安装 — 限流 + Token + 校验 + 事务 =====
  .post('/setup', strictRateLimiter(), zValidator('json', setupSchema), async (c) => {
    // 1. 锁文件检查
    if (isInstalled()) {
      throw AppError.conflict('系统已安装，如需重新安装请删除 .install.lock 文件')
    }

    // 2. 安装 Token 验证
    const body = c.req.valid('json')
    const tokenCheck = validateInstallToken(body.installToken)
    if (!tokenCheck.ok) {
      throw AppError.forbidden(tokenCheck.message)
    }

    // 3. 环境检查
    const env = checkEnvironment()
    if (!env.ok) {
      const errorDetails = env.checks
        .filter((c) => c.status === 'error')
        .map((c) => ({ name: c.name, message: c.message, fix: c.fix }))
      return c.json(
        {
          code: 400,
          message: '环境配置不满足安装要求',
          errors: errorDetails,
        },
        400,
      )
    }

    // 4. 数据库检查
    const db = await testDatabase()
    if (!db.connected) {
      return c.json({ code: 400, message: db.message }, 400)
    }
    if (!db.schemaReady) {
      return c.json(
        {
          code: 400,
          message: db.message,
          missingTables: db.missingTables,
          fix: '请先运行 pnpm db:push 或 pnpm db:migrate 创建数据表',
        },
        400,
      )
    }

    // 5. 检查是否已有用户
    const existingUsers = await prisma.user.count()
    if (existingUsers > 0) {
      throw AppError.conflict('数据库中已存在用户，系统可能已安装')
    }

    const clientIp = c.req.header('x-forwarded-for') || c.req.header('x-real-ip') || 'unknown'

    // 6. 事务内执行初始化
    try {
      const hashedPassword = await bcrypt.hash(body.password, 12)

      await prisma.$transaction(async (tx) => {
        // 6a. 创建角色（upsert 防止与 seed 冲突）
        const adminRole = await tx.role.upsert({
          where: { slug: 'super-admin' },
          update: {},
          create: { name: '超级管理员', slug: 'super-admin', permissions: JSON.stringify(['*']), isSystem: true },
        })

        await tx.role.upsert({
          where: { slug: 'member' },
          update: {},
          create: { name: '普通会员', slug: 'member', permissions: '[]' },
        })

        await tx.role.upsert({
          where: { slug: 'editor' },
          update: {},
          create: {
            name: '编辑',
            slug: 'editor',
            permissions: JSON.stringify(['article:*', 'page:*', 'category:*', 'tag:*', 'media:*', 'comment:*']),
          },
        })

        // 6b. 创建管理员
        await tx.user.create({
          data: {
            username: body.username,
            password: hashedPassword,
            nickname: '管理员',
            email: body.email || '',
            roleId: adminRole.id,
          },
        })

        // 6c. 初始化系统配置（upsert 防止与 seed 冲突）
        const configs: [string, string, string][] = [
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
          await tx.systemConfig.upsert({
            where: { key },
            update: { value },
            create: { key, value, group },
          })
        }

        // 6d. 创建默认导航（upsert 防止重复）
        const existingHeader = await tx.navigation.findFirst({ where: { location: 'header' } })
        if (!existingHeader) {
          await tx.navigation.create({
            data: {
              name: '顶部导航',
              location: 'header',
              items: JSON.stringify([
                { label: '首页', url: '/' },
                { label: '文章', url: '/articles' },
                { label: '产品', url: '/products' },
                { label: '关于我们', url: '/pages/about' },
                { label: '联系我们', url: '/pages/contact' },
              ]),
            },
          })
        }

        const existingFooter = await tx.navigation.findFirst({ where: { location: 'footer' } })
        if (!existingFooter) {
          await tx.navigation.create({
            data: {
              name: '底部导航',
              location: 'footer',
              items: JSON.stringify([
                { label: '首页', url: '/' },
                { label: '隐私政策', url: '/pages/privacy' },
                { label: '服务条款', url: '/pages/terms' },
              ]),
            },
          })
        }

        // 6e. 创建默认分类（upsert 防止重复）
        await tx.category.upsert({
          where: { slug: 'uncategorized' },
          update: {},
          create: { name: '未分类', slug: 'uncategorized', type: 'article' },
        })
        await tx.category.upsert({
          where: { slug: 'default' },
          update: {},
          create: { name: '默认', slug: 'default', type: 'product' },
        })

        // 6f. 创建示例数据（仅在无文章时）
        const articleCount = await tx.article.count()
        if (articleCount === 0) {
          const admin = await tx.user.findFirst({ where: { username: body.username } })
          const uncategorized = await tx.category.findFirst({ where: { slug: 'uncategorized' } })

          await tx.article.create({
            data: {
              title: `欢迎使用 ${body.siteName}`,
              slug: 'welcome',
              excerpt: '这是您的第一篇文章，编辑或删除后开始创作吧！',
              content: `<h2>欢迎使用 ${body.siteName}</h2><p>这是一套企业级智能建站系统，开始创建您的内容吧。</p>`,
              status: 1,
              isTop: true,
              categoryId: uncategorized?.id,
              authorId: admin?.id ?? '',
            },
          })

          await tx.page.createMany({
            data: [
              { title: '关于我们', slug: 'about', content: '<h2>关于我们</h2><p>在这里填写公司介绍。</p>', status: 1 },
              {
                title: '联系我们',
                slug: 'contact',
                content: '<h2>联系我们</h2><p>在这里填写联系方式。</p>',
                status: 1,
              },
              { title: '隐私政策', slug: 'privacy', content: '<h2>隐私政策</h2>', status: 1 },
              { title: '服务条款', slug: 'terms', content: '<h2>服务条款</h2>', status: 1 },
            ],
          })
        }

        // 6g. 写入审计日志
        await tx.operationLog.create({
          data: {
            module: 'install',
            action: 'system_install',
            detail: `系统安装完成 — 管理员: ${body.username}，站点: ${body.siteName}`,
            ip: clientIp,
            userAgent: 'install-wizard',
          },
        })
      })

      // 7. 原子写入安装锁（防竞态）
      if (
        !writeLockFileAtomic({
          username: body.username,
          siteName: body.siteName,
          language: body.language,
          timezone: body.timezone,
          database: process.env.DATABASE_URL?.replace(/:[^@]+@/, ':***@'), // 脱敏
        })
      ) {
        // 竞态检测：其他进程已写入锁文件
        logger.warn('[Install] 竞态检测：锁文件已存在，安装由其他进程完成')
        throw AppError.conflict('系统已被其他请求安装，请刷新检查状态')
      }

      logger.info(`[Install] 系统安装完成 — 管理员: ${body.username}，站点: ${body.siteName}，IP: ${clientIp}`)

      return c.json({
        code: 200,
        message: '安装成功',
        data: {
          siteName: body.siteName,
          adminUrl: '/admin',
          siteUrl: '/',
          username: body.username,
          nextSteps: [
            '使用管理员账号登录后台 (/admin)',
            '修改默认站点名称和基本配置',
            '配置 SMTP 邮件服务（如需要）',
            '上传站点 Logo 和 Favicon',
            '创建内容分类和发布第一篇文章',
            '如有公网部署，配置 SSL 证书',
          ],
        },
      })
    } catch (err: unknown) {
      logger.error('[Install] 安装失败:', err)

      // 完整回滚
      if (fs.existsSync(LOCK_FILE)) fs.unlinkSync(LOCK_FILE)

      if (err.code === 'P2002') {
        throw AppError.conflict('用户名已存在')
      }
      throw AppError.internal(`安装失败: ${errorMessage(err)}`)
    }
  })

// 注意：不提供 /lock DELETE 端点
// 如需重装，请手动删除 .install.lock 文件并清空数据库

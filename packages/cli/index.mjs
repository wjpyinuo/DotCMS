#!/usr/bin/env node

/**
 * create-dotcms — DotCMS 项目脚手架
 *
 * 用法:
 *   npx create-dotcms my-site
 *   pnpm create dotcms my-site
 *   bunx create-dotcms my-site
 *
 * 功能:
 *   1. 克隆 DotCMS 模板
 *   2. 安装依赖
 *   3. 生成 .env 配置
 *   4. 可选初始化数据库
 */
import { execSync } from 'node:child_process'
import { existsSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
import { createInterface } from 'node:readline'

// ===== Colors =====
const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
}

const log = {
  info: (msg) => console.log(`${c.blue}ℹ${c.reset} ${msg}`),
  success: (msg) => console.log(`${c.green}✔${c.reset} ${msg}`),
  warn: (msg) => console.log(`${c.yellow}⚠${c.reset} ${msg}`),
  error: (msg) => console.error(`${c.red}✖${c.reset} ${msg}`),
  step: (n, msg) => console.log(`\n${c.bold}${c.cyan}[${n}/5]${c.reset} ${msg}`),
}

// ===== Helpers =====
function run(cmd, opts = {}) {
  try {
    execSync(cmd, { stdio: 'inherit', ...opts })
    return true
  } catch {
    return false
  }
}

function genSecret(len = 48) {
  return randomBytes(len).toString('base64url')
}

function prompt(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  return new Promise((resolve) => rl.question(question, (ans) => { rl.close(); resolve(ans.trim()) }))
}

// ===== Main =====
async function main() {
  console.log(`
${c.bold}${c.cyan}  ╔══════════════════════════════════════╗
  ║       DotCMS — 企业级智能建站系统      ║
  ║    Hono + Nuxt 4 + Vue 3 + Prisma    ║
  ╚══════════════════════════════════════╝${c.reset}
`)

  // 1. 项目名
  let projectName = process.argv[2]
  if (!projectName) {
    projectName = await prompt(`${c.bold}项目名称${c.reset} (my-dotcms): `) || 'my-dotcms'
  }

  const projectDir = resolve(process.cwd(), projectName)
  if (existsSync(projectDir)) {
    log.error(`目录已存在: ${projectDir}`)
    process.exit(1)
  }

  // 2. 克隆模板
  log.step(1, '下载项目模板...')
  const repoUrl = 'https://github.com/wjpyinuo/DotCMS.git'
  const ok = run(`git clone --depth 1 ${repoUrl} "${projectDir}"`)
  if (!ok) {
    // 回退: 直接下载 zip
    log.warn('git clone 失败，尝试下载 zip...')
    run(`curl -sL https://github.com/wjpyinuo/DotCMS/archive/refs/heads/main.zip -o /tmp/dotcms.zip`)
    run(`unzip -q /tmp/dotcms.zip -d /tmp/dotcms-tmp`)
    run(`mv /tmp/dotcms-tmp/DotCMS-main "${projectDir}"`)
    run(`rm -rf /tmp/dotcms-tmp /tmp/dotcms.zip`)
  }
  // 删除 .git
  run(`rm -rf "${join(projectDir, '.git')}"`)
  run(`git init "${projectDir}"`)
  log.success('模板下载完成')

  // 3. 生成 .env
  log.step(2, '生成环境配置...')
  const envExamplePath = join(projectDir, '.env.example')
  const envPath = join(projectDir, '.env')

  let envContent = ''
  if (existsSync(envExamplePath)) {
    envContent = readFileSync(envExamplePath, 'utf-8')
  }

  // 自动生成密钥
  envContent = envContent
    .replace(/JWT_SECRET=.*/, `JWT_SECRET=${genSecret()}`)
    .replace(/ENCRYPTION_KEY=.*/, `ENCRYPTION_KEY=${genSecret()}`)
    .replace(/MYSQL_ROOT_PASSWORD=.*/, `MYSQL_ROOT_PASSWORD=${genSecret(16)}`)
    .replace(/MYSQL_PASSWORD=.*/, `MYSQL_PASSWORD=${genSecret(16)}`)
    .replace(/REDIS_PASSWORD=.*/, `REDIS_PASSWORD=${genSecret(16)}`)
    .replace(/MEILI_MASTER_KEY=.*/, `MEILI_MASTER_KEY=${genSecret(16)}`)

  writeFileSync(envPath, envContent)
  log.success('.env 已生成（自动生成安全密钥）')

  // 4. 安装依赖
  log.step(3, '安装依赖...')
  const pm = detectPackageManager()
  log.info(`包管理器: ${pm}`)
  run(`cd "${projectDir}" && ${pm} install`)
  log.success('依赖安装完成')

  // 5. 数据库提示
  log.step(4, '数据库初始化提示...')
  console.log(`
  ${c.dim}确保 MySQL 和 Redis 已运行，然后执行:${c.reset}
  ${c.cyan}${pm} run db:push${c.reset}     # 推送 Schema
  ${c.cyan}${pm} run db:seed${c.reset}     # 初始化数据

  ${c.dim}或使用 Docker:${c.reset}
  ${c.cyan}docker compose up -d${c.reset}
`)

  // 6. 完成
  log.step(5, '完成!')
  console.log(`
  ${c.green}${c.bold}项目已创建: ${projectName}${c.reset}

  ${c.dim}启动开发:${c.reset}
  ${c.cyan}cd ${projectName}
  ${pm} run dev${c.reset}

  ${c.dim}服务地址:${c.reset}
  • API 后端:  ${c.cyan}http://localhost:3000${c.reset}
  • 前台展示:  ${c.cyan}http://localhost:3001${c.reset}
  • 后台管理:  ${c.cyan}http://localhost:5173${c.reset}

  ${c.dim}文档: https://github.com/wjpyinuo/DotCMS#readme${c.reset}
`)
}

function detectPackageManager() {
  const userAgent = process.env.npm_config_user_agent || ''
  if (userAgent.startsWith('pnpm')) return 'pnpm'
  if (userAgent.startsWith('yarn')) return 'yarn'
  if (userAgent.startsWith('bun')) return 'bun'
  // 检测全局安装
  try { execSync('pnpm --version', { stdio: 'ignore' }); return 'pnpm' } catch { /* not installed */ }
  try { execSync('yarn --version', { stdio: 'ignore' }); return 'yarn' } catch { /* not installed */ }
  return 'npm'
}

main().catch((err) => {
  log.error(err.message)
  process.exit(1)
})

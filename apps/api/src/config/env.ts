/**
 * 环境变量 Zod Schema — 启动时一次性校验，类型安全
 */
import { z } from 'zod'

const envSchema = z.object({
  // ---- 必填 ----
  DATABASE_URL: z.string().url('DATABASE_URL 必须是有效的数据库连接 URL'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET 长度不足 32 字符'),
  ENCRYPTION_KEY: z.string().min(32, 'ENCRYPTION_KEY 长度不足 32 字符'),

  // ---- 可选（带默认值）----
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  JWT_EXPIRES: z.string().default('15m'),
  JWT_REFRESH_EXPIRES: z.string().default('7d'),

  SITE_URL: z.string().url().default('http://localhost:3001'),
  CORS_ORIGIN: z.string().default('http://localhost:3001,http://localhost:5173'),

  TRUST_PROXY: z.coerce.number().int().min(0).max(1).default(0),
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),

  UPLOAD_DIR: z.string().default('./uploads'),
  UPLOAD_MAX_SIZE: z.coerce.number().positive().default(50),

  // ---- 可选（无默认值）----
  REDIS_URL: z.string().optional(),
  REDIS_PASSWORD: z.string().optional(),
  MYSQL_ROOT_PASSWORD: z.string().optional(),
  MYSQL_PASSWORD: z.string().optional(),
  INSTALL_TOKEN: z.string().optional(),
  DB_POOL_SIZE: z.coerce.number().int().positive().default(10),
  DB_POOL_TIMEOUT: z.coerce.number().int().positive().default(10),
})

export type Env = z.infer<typeof envSchema>

/**
 * 校验并导出类型安全的环境变量
 * 在进程启动时调用一次，校验失败直接退出
 */
export function validateEnv(): Env {
  const result = envSchema.safeParse(process.env)

  if (!result.success) {
    console.error('❌ 环境变量校验失败:')
    for (const issue of result.error.issues) {
      console.error(`  - ${issue.path.join('.')}: ${issue.message}`)
    }
    console.error('\n请参考 .env.example 配置后重新启动')
    process.exit(1)
  }

  return result.data
}

// 导出已校验的环境变量（单例）
let _env: Env | null = null

export function getEnv(): Env {
  if (!_env) {
    _env = validateEnv()
  }
  return _env
}

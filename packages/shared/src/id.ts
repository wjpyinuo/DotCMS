/**
 * ID 生成工具
 *
 * 提供 UUID v4 和 ULID 两种 ID 生成策略：
 * - UUID v4: 现有表使用，Prisma 原生支持
 * - ULID: 新表推荐使用，时间有序，MySQL B+ 树友好
 *
 * ULID 特性：
 *   - 26 字符（Crockford Base32）
 *   - 前 48 位为毫秒时间戳 → 天然排序
 *   - 后 80 位为随机数 → 无碰撞
 *   - 比 UUID 短 10 字符，URL 友好
 *
 * 使用方式（Prisma Extension 自动注入，无需手动指定）：
 *   model NewTable {
 *     id        String  @id @db.VarChar(26)
 *     createdAt DateTime @default(now())
 *   }
 *
 *   // 现有模型保持
 *   id String @id @default(uuid()) @db.VarChar(36)
 */

// ==================== 跨平台 crypto 兼容 ====================

/** 获取可用的 crypto 对象（浏览器: globalThis.crypto, Node: node:crypto） */
function getCrypto(): Crypto {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto as Crypto
  }
  // Node.js fallback
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const nodeCrypto = require('node:crypto') as typeof import('node:crypto')
  return nodeCrypto as unknown as Crypto
}

/** 生成指定字节数的随机 buffer */
function randomBytes(len: number): Uint8Array {
  const c = getCrypto()
  if (typeof c.getRandomValues === 'function') {
    return c.getRandomValues(new Uint8Array(len))
  }
  // Node.js fallback
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const nodeCrypto = require('node:crypto') as typeof import('node:crypto')
  return new Uint8Array(nodeCrypto.randomBytes(len))
}

// ==================== UUID v4 ====================

/** 生成 UUID v4（36 字符，含连字符） */
export function generateUuid(): string {
  return getCrypto().randomUUID()
}

/** 生成无连字符 UUID v4（32 字符） */
export function generateUuidCompact(): string {
  return getCrypto().randomUUID().replace(/-/g, '')
}

// ==================== ULID ====================

const ENCODING = '0123456789ABCDEFGHJKMNPQRSTVWXYZ' // Crockford Base32 (无 I, L, O, U)
const ENCODING_LEN = ENCODING.length
const TIME_LEN = 10 // 48 位时间戳 → 10 个 Base32 字符
const RANDOM_LEN = 16 // 80 位随机数 → 16 个 Base32 字符
const ULID_LEN = TIME_LEN + RANDOM_LEN // 26 字符

// ULID 最大时间戳：2^48 - 1 毫秒 ≈ 10889 年
const MAX_TIME = Math.pow(2, 48) - 1

/**
 * 将 48 位时间戳编码为 10 个 Base32 字符
 */
function encodeTime(time: number, len: number): string {
  if (time > MAX_TIME) throw new RangeError(`ULID 时间戳超出范围: ${time}`)
  if (time < 0) throw new RangeError(`ULID 时间戳不能为负数: ${time}`)

  let str = ''
  for (let i = len - 1; i >= 0; i--) {
    const mod = time % ENCODING_LEN
    str = ENCODING[mod] + str
    time = (time - mod) / ENCODING_LEN
  }
  return str
}

/**
 * 生成指定长度的随机 Base32 字符串
 */
function encodeRandom(len: number): string {
  const bytes = randomBytes(len)
  let str = ''
  for (let i = 0; i < len; i++) {
    str += ENCODING[bytes[i] % ENCODING_LEN]
  }
  return str
}

/**
 * 生成 ULID（26 字符，时间有序）
 *
 * @param timestamp 可选的时间戳（毫秒），默认使用当前时间
 * @returns 26 字符的 ULID 字符串
 *
 * @example
 * generateUlid()                     // '01J7M3X2Z9ABCDEF0123456789'
 * generateUlid(Date.now())           // 使用当前时间
 * generateUlid(1718000000000)        // 使用指定时间
 */
export function generateUlid(timestamp?: number): string {
  const time = timestamp ?? Date.now()
  return encodeTime(time, TIME_LEN) + encodeRandom(RANDOM_LEN)
}

/**
 * 从 ULID 提取时间戳
 */
export function extractTimestamp(ulid: string): number {
  if (ulid.length !== ULID_LEN) {
    throw new RangeError(`ULID 长度应为 ${ULID_LEN}，收到 ${ulid.length}`)
  }

  let time = 0
  for (let i = 0; i < TIME_LEN; i++) {
    const char = ulid[i].toUpperCase()
    const idx = ENCODING.indexOf(char)
    if (idx === -1) throw new RangeError(`无效的 ULID 字符: ${char}`)
    time = time * ENCODING_LEN + idx
  }
  return time
}

/**
 * 检查字符串是否为有效的 ULID 格式
 */
export function isUlid(value: string): boolean {
  if (value.length !== ULID_LEN) return false
  return /^[0-9A-HJKMNP-TV-Z]{26}$/i.test(value)
}

// ==================== 通用 ====================

/**
 * 根据策略生成 ID
 * @param strategy 'uuid' | 'ulid'，默认 'ulid'（新项目推荐）
 */
export function generateId(strategy: 'uuid' | 'ulid' = 'ulid'): string {
  return strategy === 'uuid' ? generateUuid() : generateUlid()
}

/** ID 格式类型 */
export type IdFormat = 'uuid' | 'ulid'

/** 检测 ID 格式 */
export function detectIdFormat(id: string): IdFormat | 'unknown' {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return 'uuid'
  if (isUlid(id)) return 'ulid'
  return 'unknown'
}

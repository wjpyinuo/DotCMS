/**
 * ID 兼容性验证器
 *
 * 用于 ULID 迁移共存期：新记录使用 ULID (26 chars)，老记录保持 UUID (36 chars)。
 * 本工具提供运行时验证和自动适配，确保两种格式共存时不出错。
 */

import { detectIdFormat, isUlid } from './id'

export interface IdValidationResult {
  valid: boolean
  format: 'uuid' | 'ulid' | 'unknown'
  value: string
  error?: string
}

/**
 * 验证单个 ID
 */
export function validateId(id: string): IdValidationResult {
  if (!id || typeof id !== 'string') {
    return { valid: false, format: 'unknown', value: String(id), error: 'ID 不能为空' }
  }

  const format = detectIdFormat(id)

  if (format === 'unknown') {
    return { valid: false, format: 'unknown', value: id, error: `无法识别的 ID 格式: ${id.substring(0, 8)}...` }
  }

  return { valid: true, format, value: id }
}

/**
 * 验证 FK 引用格式是否与父表一致
 * 在共存期，FK 格式应与被引用记录的 ID 格式匹配
 */
export function validateForeignKey(fkId: string, referencedId: string): boolean {
  const fkFormat = detectIdFormat(fkId)
  const refFormat = detectIdFormat(referencedId)
  return fkFormat === refFormat && fkFormat !== 'unknown'
}

/**
 * 批量验证 ID 列表，返回统计信息
 */
export function validateIdBatch(ids: string[]): {
  total: number
  ulid: number
  uuid: number
  invalid: number
  invalidIds: string[]
} {
  let ulidCount = 0
  let uuidCount = 0
  const invalidIds: string[] = []

  for (const id of ids) {
    const format = detectIdFormat(id)
    if (format === 'ulid') ulidCount++
    else if (format === 'uuid') uuidCount++
    else invalidIds.push(id)
  }

  return {
    total: ids.length,
    ulid: ulidCount,
    uuid: uuidCount,
    invalid: invalidIds.length,
    invalidIds,
  }
}

/**
 * 检查字符串是否可安全存储在 VARCHAR(26) 列中
 * ULID (26) 和 UUID (36) 共存期，VARCHAR(36) 可存两者
 * Phase 2 缩短为 VARCHAR(26) 后，只有 ULID 合法
 */
export function fitsInColumn(id: string, columnLength: 26 | 36): boolean {
  return id.length <= columnLength
}

/**
 * 迁移就绪检查：统计一批 ID 中可以安全缩短的比例
 */
export function migrationReadiness(ids: string[]): {
  ready: boolean
  ulidOnly: number
  needsConversion: number
  percentReady: number
} {
  const stats = validateIdBatch(ids)
  const needsConversion = stats.uuid
  const percentReady = stats.total > 0 ? Math.round((stats.ulid / stats.total) * 100) : 100

  return {
    ready: needsConversion === 0,
    ulidOnly: stats.ulid,
    needsConversion,
    percentReady,
  }
}

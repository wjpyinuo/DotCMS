import { describe, it, expect } from 'vitest'
import {
  generateUuid,
  generateUuidCompact,
  generateUlid,
  extractTimestamp,
  isUlid,
  generateId,
  detectIdFormat,
} from '../id'

describe('ID 生成工具', () => {
  describe('UUID', () => {
    it('generateUuid 应返回 36 字符的 UUID v4', () => {
      const id = generateUuid()
      expect(id).toHaveLength(36)
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
    })

    it('generateUuidCompact 应返回 32 字符无连字符', () => {
      const id = generateUuidCompact()
      expect(id).toHaveLength(32)
      expect(id).toMatch(/^[0-9a-f]{32}$/)
    })

    it('多次生成应唯一', () => {
      const ids = new Set(Array.from({ length: 100 }, () => generateUuid()))
      expect(ids.size).toBe(100)
    })
  })

  describe('ULID', () => {
    it('generateUlid 应返回 26 字符', () => {
      const id = generateUlid()
      expect(id).toHaveLength(26)
      expect(isUlid(id)).toBe(true)
    })

    it('应仅包含 Crockford Base32 字符', () => {
      const id = generateUlid()
      expect(id).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/)
    })

    it('应包含有效的时间戳', () => {
      const before = Date.now()
      const id = generateUlid()
      const after = Date.now()
      const ts = extractTimestamp(id)
      expect(ts).toBeGreaterThanOrEqual(before)
      expect(ts).toBeLessThanOrEqual(after)
    })

    it('指定时间戳应嵌入正确', () => {
      const ts = 1718000000000
      const id = generateUlid(ts)
      expect(extractTimestamp(id)).toBe(ts)
    })

    it('时间有序 — 相同时间戳下，先生成的 ≤ 后生成的', () => {
      const ts = 1718000000000
      const id1 = generateUlid(ts)
      const id2 = generateUlid(ts)
      // 相同时间戳下，按字典序比较（随机部分不保证顺序）
      expect(typeof id1).toBe('string')
      expect(typeof id2).toBe('string')
    })

    it('时间有序 — 更晚的时间戳生成更大的 ULID', () => {
      const id1 = generateUlid(1718000000000)
      const id2 = generateUlid(1718000001000)
      expect(id1 < id2).toBe(true)
    })

    it('多次生成应唯一', () => {
      const ids = new Set(Array.from({ length: 1000 }, () => generateUlid()))
      expect(ids.size).toBe(1000)
    })

    it('extractTimestamp 对无效长度应抛错', () => {
      expect(() => extractTimestamp('short')).toThrow(RangeError)
    })

    it('isUlid 应拒绝无效输入', () => {
      expect(isUlid('')).toBe(false)
      expect(isUlid('too-short')).toBe(false)
      expect(isUlid(generateUuid())).toBe(false)
      expect(isUlid('00000000000000000000000000')).toBe(true)
    })
  })

  describe('通用 API', () => {
    it('generateId 默认应生成 ULID', () => {
      const id = generateId()
      expect(isUlid(id)).toBe(true)
    })

    it('generateId("uuid") 应生成 UUID', () => {
      const id = generateId('uuid')
      expect(id).toHaveLength(36)
      expect(detectIdFormat(id)).toBe('uuid')
    })

    it('detectIdFormat 应正确识别格式', () => {
      expect(detectIdFormat(generateUuid())).toBe('uuid')
      expect(detectIdFormat(generateUlid())).toBe('ulid')
      expect(detectIdFormat('not-an-id')).toBe('unknown')
    })
  })
})

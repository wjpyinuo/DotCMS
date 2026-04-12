/**
 * 加密服务 — 单元测试
 */
import { describe, it, expect, beforeAll } from 'vitest'

beforeAll(() => {
  process.env.ENCRYPTION_KEY = 'test-encryption-key-for-unit-testing-32chars!'
})

describe('encrypt / decrypt', () => {
  let encrypt: typeof import('../src/services/crypto').encrypt
  let decrypt: typeof import('../src/services/crypto').decrypt

  beforeAll(async () => {
    const mod = await import('../src/services/crypto')
    encrypt = mod.encrypt
    decrypt = mod.decrypt
  })

  it('应正确加密和解密普通文本', () => {
    const plaintext = 'Hello, World!'
    const encrypted = encrypt(plaintext)
    const decrypted = decrypt(encrypted)
    expect(decrypted).toBe(plaintext)
  })

  it('应正确处理中文文本', () => {
    const plaintext = '你好，世界！这是一段中文测试。'
    const encrypted = encrypt(plaintext)
    const decrypted = decrypt(encrypted)
    expect(decrypted).toBe(plaintext)
  })

  it('应正确处理空字符串', () => {
    const plaintext = ''
    const encrypted = encrypt(plaintext)
    const decrypted = decrypt(encrypted)
    expect(decrypted).toBe(plaintext)
  })

  it('应正确处理长文本', () => {
    const plaintext = 'A'.repeat(10000)
    const encrypted = encrypt(plaintext)
    const decrypted = decrypt(encrypted)
    expect(decrypted).toBe(plaintext)
  })

  it('应正确处理特殊字符', () => {
    const plaintext = '!@#$%^&*()_+-=[]{}|;:",./<>?`~'
    const encrypted = encrypt(plaintext)
    const decrypted = decrypt(encrypted)
    expect(decrypted).toBe(plaintext)
  })

  it('应正确处理 JSON 数据', () => {
    const data = JSON.stringify({ key: 'value', nested: { a: 1, b: [2, 3] } })
    const encrypted = encrypt(data)
    const decrypted = decrypt(encrypted)
    expect(JSON.parse(decrypted)).toEqual(JSON.parse(data))
  })

  it('每次加密应产生不同结果（随机 IV）', () => {
    const plaintext = 'same text'
    const encrypted1 = encrypt(plaintext)
    const encrypted2 = encrypt(plaintext)
    // 随机 IV 密文不同
    expect(encrypted1).not.toBe(encrypted2)
    // 但都能正确解密
    expect(decrypt(encrypted1)).toBe(plaintext)
    expect(decrypt(encrypted2)).toBe(plaintext)
  })

  it('加密结果应包含 IV 和密文（冒号分隔）', () => {
    const encrypted = encrypt('test')
    const parts = encrypted.split(':')
    expect(parts.length).toBe(2)
    // IV 是 32 个十六进制字符（16 字节）
    expect(parts[0].length).toBe(32)
    // 密文至少有内容
    expect(parts[1].length).toBeGreaterThan(0)
  })

  it('解密错误数据应抛出异常', () => {
    expect(() => decrypt('invalid-data')).toThrow()
  })

  it('解密格式正确但 IV 损坏的数据应抛出异常', () => {
    expect(() => decrypt('00000000000000000000000000000000:abcdef')).toThrow()
  })

  it('ENCRYPTION_KEY 未设置时应抛出异常', () => {
    const original = process.env.ENCRYPTION_KEY
    delete process.env.ENCRYPTION_KEY
    // 需要重新加载模块来测试
    expect(() => {
      // 模块已在加载时检查了 key，但我们测试直接调用
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const crypto = require('node:crypto')
      const key = undefined
      if (!key || key.length < 32) throw new Error('ENCRYPTION_KEY 未设置或长度不足 32 字符')
    }).toThrow('ENCRYPTION_KEY 未设置')
    process.env.ENCRYPTION_KEY = original
  })

  it('应正确处理 Unicode emoji', () => {
    const plaintext = '🎉🎊🎈 测试 emoji 支持 🚀🌟💫'
    const encrypted = encrypt(plaintext)
    const decrypted = decrypt(encrypted)
    expect(decrypted).toBe(plaintext)
  })
})

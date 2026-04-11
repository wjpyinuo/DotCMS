/**
 * Crypto Service 测试
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest'

const OLD_ENV = process.env.ENCRYPTION_KEY

beforeAll(() => {
  process.env.ENCRYPTION_KEY = 'test-encryption-key-for-unit-testing!'
})

afterAll(() => {
  process.env.ENCRYPTION_KEY = OLD_ENV
})

describe('Crypto Service', () => {
  it('encrypt 和 decrypt 可逆', async () => {
    const { encrypt, decrypt } = await import('../../src/services/crypto')
    const plaintext = 'Hello, World! 你好世界'
    const encrypted = encrypt(plaintext)
    expect(encrypted).not.toBe(plaintext)
    expect(decrypt(encrypted)).toBe(plaintext)
  })

  it('每次加密产生不同密文（随机 IV）', async () => {
    const { encrypt } = await import('../../src/services/crypto')
    const a = encrypt('same text')
    const b = encrypt('same text')
    expect(a).not.toBe(b)
  })

  it('加密结果包含 IV 分隔符', async () => {
    const { encrypt } = await import('../../src/services/crypto')
    const encrypted = encrypt('test')
    const parts = encrypted.split(':')
    expect(parts).toHaveLength(2)
    expect(parts[0]).toHaveLength(32)
  })

  it('ENCRYPTION_KEY 未设置时抛出错误', async () => {
    // 需要重新加载模块以清除缓存的 getKey()
    vi.resetModules()
    delete process.env.ENCRYPTION_KEY
    const { encrypt } = await import('../../src/services/crypto')
    expect(() => encrypt('test')).toThrow('ENCRYPTION_KEY')
    process.env.ENCRYPTION_KEY = 'test-encryption-key-for-unit-testing!'
  })

  it('空字符串可加密解密', async () => {
    const { encrypt, decrypt } = await import('../../src/services/crypto')
    const encrypted = encrypt('')
    expect(decrypt(encrypted)).toBe('')
  })

  it('特殊字符可加密解密', async () => {
    const { encrypt, decrypt } = await import('../../src/services/crypto')
    const text = '!@#$%^&*()_+-=[]{}|;\'",.<>?/~`\n\t\r'
    expect(decrypt(encrypt(text))).toBe(text)
  })
})

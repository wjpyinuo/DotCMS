import { describe, it, expect, vi, beforeEach } from 'vitest'
import { parseExpiry, getCookie, setAuthCookies, clearAuthCookies, generateDeviceFingerprint } from '../src/src/services/auth-cookies'

describe('auth-cookies', () => {
  describe('parseExpiry', () => {
    it('should parse seconds', () => {
      expect(parseExpiry('30s')).toBe(30)
    })
    it('should parse minutes', () => {
      expect(parseExpiry('5m')).toBe(300)
    })
    it('should parse hours', () => {
      expect(parseExpiry('1h')).toBe(3600)
    })
    it('should parse days', () => {
      expect(parseExpiry('7d')).toBe(604800)
    })
    it('should return default for invalid format', () => {
      expect(parseExpiry('invalid')).toBe(900)
      expect(parseExpiry('')).toBe(900)
    })
  })

  describe('getCookie', () => {
    it('should extract cookie value', () => {
      const c = createMockContext({ cookie: 'token=abc123; other=xyz' })
      expect(getCookie(c as any, 'token')).toBe('abc123')
    })
    it('should return null for missing cookie header', () => {
      const c = createMockContext({})
      expect(getCookie(c as any, 'token')).toBeNull()
    })
    it('should return null for missing cookie name', () => {
      const c = createMockContext({ cookie: 'other=xyz' })
      expect(getCookie(c as any, 'token')).toBeNull()
    })
    it('should handle URL-encoded values', () => {
      const c = createMockContext({ cookie: 'token=hello%20world' })
      expect(getCookie(c as any, 'token')).toBe('hello world')
    })
  })

  describe('setAuthCookies', () => {
    it('should set access and refresh cookies', () => {
      const headers: Record<string, string> = {}
      const c = createMockContext({}, headers)
      setAuthCookies(c as any, 'access-xxx', 'refresh-yyy')
      const setCookie = headers['Set-Cookie']
      expect(setCookie).toContain('access_token=access-xxx')
      expect(setCookie).toContain('refresh_token=refresh-yyy')
      expect(setCookie).toContain('HttpOnly')
      expect(setCookie).toContain('SameSite=Lax')
    })
  })

  describe('clearAuthCookies', () => {
    it('should clear auth cookies with Max-Age=0', () => {
      const headers: Record<string, string> = {}
      const c = createMockContext({}, headers)
      clearAuthCookies(c as any)
      const setCookie = headers['Set-Cookie']
      expect(setCookie).toContain('Max-Age=0')
      expect(setCookie).toContain('access_token=')
      expect(setCookie).toContain('refresh_token=')
    })
  })

  describe('generateDeviceFingerprint', () => {
    it('should generate consistent fingerprint for same headers', () => {
      const c1 = createMockContext({ 'user-agent': 'Mozilla/5.0', 'accept-language': 'zh-CN', 'accept-encoding': 'gzip' })
      const c2 = createMockContext({ 'user-agent': 'Mozilla/5.0', 'accept-language': 'zh-CN', 'accept-encoding': 'gzip' })
      const fp1 = generateDeviceFingerprint(c1 as any, 'test-secret')
      const fp2 = generateDeviceFingerprint(c2 as any, 'test-secret')
      expect(fp1).toBe(fp2)
      expect(fp1).toHaveLength(16)
    })
    it('should generate different fingerprints for different headers', () => {
      const c1 = createMockContext({ 'user-agent': 'Chrome' })
      const c2 = createMockContext({ 'user-agent': 'Firefox' })
      const fp1 = generateDeviceFingerprint(c1 as any, 'test-secret')
      const fp2 = generateDeviceFingerprint(c2 as any, 'test-secret')
      expect(fp1).not.toBe(fp2)
    })
  })
})

// ==================== Test Helpers ====================

function createMockContext(headers: Record<string, string>, responseHeaders?: Record<string, string>) {
  return {
    req: {
      header: (name: string) => headers[name.toLowerCase()] || headers[name] || undefined,
    },
    header: (name: string, value: string) => {
      if (responseHeaders) responseHeaders[name] = value
    },
  }
}

/**
 * Auth Service 测试
 *
 * Mock 了 userRepository 和 middleware/auth 中的 token 函数，
 * 隔离测试业务逻辑层。
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import bcrypt from 'bcrypt'

// Mock dependencies
vi.mock('../../src/repositories/user.repository', () => ({
  userRepository: {
    findByUsername: vi.fn(),
    findByEmail: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
}))

vi.mock('../../middleware/auth', () => ({
  getSecret: vi.fn(() => 'test-jwt-secret-32chars-long-enough'),
  generateToken: vi.fn(() => 'mock-access-token'),
  blacklistToken: vi.fn(),
  trackRefreshToken: vi.fn(),
  isRefreshTokenValid: vi.fn(),
  revokeRefreshToken: vi.fn(),
  revokeAllRefreshTokens: vi.fn(),
  revokeAllUserTokens: vi.fn(),
}))

import { AuthService } from '../../src/services/domain/auth.service'
import { AppError } from '../../src/utils/errors'
import { userRepository } from '../../../src/repositories/user.repository'

describe('AuthService', () => {
  let service: AuthService

  beforeEach(() => {
    vi.clearAllMocks()
    service = new AuthService()
  })

  describe('register', () => {
    it('注册成功返回用户信息', async () => {
      vi.mocked(userRepository.findByUsername).mockResolvedValue(null)
      vi.mocked(userRepository.findByEmail).mockResolvedValue(null)
      vi.mocked(userRepository.create).mockResolvedValue({
        id: 'new-user-id',
        username: 'testuser',
        nickname: 'Test User',
        email: '',
        roleId: 'default',
        status: 1,
      } as any)

      const result = await service.register({
        username: 'testuser',
        password: 'StrongP@ss123',
        nickname: 'Test User',
      })

      expect(result).toHaveProperty('id', 'new-user-id')
      expect(userRepository.create).toHaveBeenCalled()
    })

    it('用户名已存在抛出 409', async () => {
      vi.mocked(userRepository.findByUsername).mockResolvedValue({ id: 'existing' } as any)

      await expect(
        service.register({ username: 'existing', password: 'StrongP@ss123', nickname: 'Test' }),
      ).rejects.toThrow(AppError)
    })

    it('密码至少 8 位', async () => {
      vi.mocked(userRepository.findByUsername).mockResolvedValue(null)

      await expect(service.register({ username: 'new', password: 'short', nickname: 'Test' })).rejects.toThrow()
    })
  })

  describe('login', () => {
    it('登录成功返回 token 对', async () => {
      vi.mocked(userRepository.findByUsername).mockResolvedValue({
        id: 'user-id',
        username: 'admin',
        password: await bcrypt.hash('password123', 10),
        nickname: 'Admin',
        email: 'admin@test.com',
        roleId: 'admin',
        status: 1,
      } as any)

      const result = await service.login({ username: 'admin', password: 'password123' })
      expect(result).toHaveProperty('user')
      expect(result).toHaveProperty('accessToken')
      expect(result).toHaveProperty('refreshToken')
    })

    it('用户名不存在抛出 401', async () => {
      vi.mocked(userRepository.findByUsername).mockResolvedValue(null)

      await expect(service.login({ username: 'nobody', password: 'pass' })).rejects.toThrow(AppError)
    })

    it('密码错误抛出 401', async () => {
      vi.mocked(userRepository.findByUsername).mockResolvedValue({
        id: 'user-id',
        username: 'admin',
        password: await bcrypt.hash('correct', 10),
        status: 1,
      } as any)

      await expect(service.login({ username: 'admin', password: 'wrong' })).rejects.toThrow(AppError)
    })

    it('用户被禁用抛出 403', async () => {
      vi.mocked(userRepository.findByUsername).mockResolvedValue({
        id: 'user-id',
        username: 'admin',
        password: await bcrypt.hash('pass', 10),
        status: 0, // 禁用
      } as any)

      await expect(service.login({ username: 'admin', password: 'pass' })).rejects.toThrow(AppError)
    })
  })
})

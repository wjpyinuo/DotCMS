/**
 * AuthService 单元测试
 *
 * 测试认证业务逻辑层，mock Repository 和 JWT。
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock repository
vi.mock('../src/repositories/user.repository', () => ({
  userRepository: {
    findByUsername: vi.fn(),
    findByUsernameOrEmail: vi.fn(),
    findById: vi.fn(),
    findByIdForAuth: vi.fn(),
    create: vi.fn(),
    findRoleBySlug: vi.fn(),
    createRole: vi.fn(),
  },
}))

// Mock bcrypt
vi.mock('bcrypt', () => ({
  default: {
    compare: vi.fn(),
    hash: vi.fn(),
  },
}))

// Mock middleware/auth for blacklistToken
vi.mock('../src/middleware/auth', () => ({
  blacklistToken: vi.fn().mockResolvedValue(undefined),
}))

import { authService } from '../src/services/domain/auth.service'
import { userRepository } from '../src/repositories/user.repository'
import bcrypt from 'bcrypt'

const mockRepo = vi.mocked(userRepository)
const mockBcrypt = vi.mocked(bcrypt)

describe('AuthService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.JWT_SECRET = 'test-secret-for-unit-tests-32chars!'
  })

  // ===== login =====
  describe('login', () => {
    it('应返回用户信息和 token 对', async () => {
      mockRepo.findByUsername.mockResolvedValue({
        id: 'user-1',
        username: 'admin',
        password: 'hashed',
        nickname: 'Admin',
        email: 'admin@test.com',
        roleId: 'role-1',
        status: 1,
      } as any)
      mockBcrypt.compare.mockResolvedValue(true as never)

      const result = await authService.login({ username: 'admin', password: '123456' })

      expect(result.user.id).toBe('user-1')
      expect(result.user.username).toBe('admin')
      expect(result.tokens.accessToken).toBeTruthy()
      expect(result.tokens.refreshToken).toBeTruthy()
      // token 应该是不同的
      expect(result.tokens.accessToken).not.toBe(result.tokens.refreshToken)
    })

    it('不存在的用户应抛出未授权', async () => {
      mockRepo.findByUsername.mockResolvedValue(null)

      await expect(authService.login({ username: 'ghost', password: '123' }))
        .rejects.toThrow('用户名或密码错误')
    })

    it('密码错误应抛出未授权', async () => {
      mockRepo.findByUsername.mockResolvedValue({
        id: 'user-1',
        username: 'admin',
        password: 'hashed',
        status: 1,
      } as any)
      mockBcrypt.compare.mockResolvedValue(false as never)

      await expect(authService.login({ username: 'admin', password: 'wrong' }))
        .rejects.toThrow('用户名或密码错误')
    })

    it('禁用账号应抛出 403', async () => {
      mockRepo.findByUsername.mockResolvedValue({
        id: 'user-1',
        username: 'admin',
        password: 'hashed',
        status: 0, // 禁用
      } as any)
      mockBcrypt.compare.mockResolvedValue(true as never)

      await expect(authService.login({ username: 'admin', password: '123456' }))
        .rejects.toThrow('账号已被禁用')
    })
  })

  // ===== register =====
  describe('register', () => {
    it('应创建用户并返回 token', async () => {
      mockRepo.findByUsernameOrEmail.mockResolvedValue(null)
      mockRepo.findRoleBySlug.mockResolvedValue({ id: 'role-member' } as any)
      mockBcrypt.hash.mockResolvedValue('hashed-password' as never)
      mockRepo.create.mockResolvedValue({
        id: 'new-user',
        username: 'newbie',
        nickname: 'New User',
        email: 'new@test.com',
        roleId: 'role-member',
        status: 1,
      } as any)

      const result = await authService.register({
        username: 'newbie',
        password: 'password123',
        nickname: 'New User',
        email: 'new@test.com',
      })

      expect(result.user.id).toBe('new-user')
      expect(result.tokens.accessToken).toBeTruthy()
      expect(mockBcrypt.hash).toHaveBeenCalledWith('password123', 12)
    })

    it('用户名已存在应抛出冲突', async () => {
      mockRepo.findByUsernameOrEmail.mockResolvedValue({ id: 'existing' } as any)

      await expect(authService.register({
        username: 'admin',
        password: '12345678',
        nickname: 'Admin',
      })).rejects.toThrow('用户名或邮箱已存在')
    })

    it('不存在 member 角色时应自动创建', async () => {
      mockRepo.findByUsernameOrEmail.mockResolvedValue(null)
      mockRepo.findRoleBySlug.mockResolvedValue(null)
      mockRepo.createRole.mockResolvedValue({ id: 'new-role' } as any)
      mockBcrypt.hash.mockResolvedValue('hashed' as never)
      mockRepo.create.mockResolvedValue({
        id: 'user-1',
        username: 'test',
        nickname: 'Test',
        email: '',
        roleId: 'new-role',
        status: 1,
      } as any)

      await authService.register({
        username: 'test',
        password: '12345678',
        nickname: 'Test',
      })

      expect(mockRepo.createRole).toHaveBeenCalledWith({
        name: '普通会员',
        slug: 'member',
        permissions: '[]',
      })
    })
  })

  // ===== getMe =====
  describe('getMe', () => {
    it('应返回用户信息', async () => {
      mockRepo.findById.mockResolvedValue({ id: 'user-1', username: 'admin' } as any)

      const result = await authService.getMe('user-1')

      expect(result.id).toBe('user-1')
      expect(mockRepo.findById).toHaveBeenCalledWith('user-1')
    })

    it('用户不存在应抛出 404', async () => {
      mockRepo.findById.mockResolvedValue(null)

      await expect(authService.getMe('ghost'))
        .rejects.toThrow('用户不存在')
    })
  })
})

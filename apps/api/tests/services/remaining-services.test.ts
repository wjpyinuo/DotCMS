/**
 * Dashboard, Role, Member, Comment services 测试
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../src/repositories/dashboard.repository', () => ({
  dashboardRepository: {
    getStats: vi.fn(),
    getTrends: vi.fn(),
  },
}))

vi.mock('../../src/repositories/role.repository', () => ({
  roleRepository: {
    findMany: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    getPermissions: vi.fn(),
    setPermissions: vi.fn(),
  },
}))

vi.mock('../../src/repositories/comment.repository', () => ({
  commentRepository: {
    findMany: vi.fn(),
    create: vi.fn(),
    approve: vi.fn(),
    delete: vi.fn(),
    count: vi.fn(),
  },
}))

vi.mock('../../src/repositories/member.repository', () => ({
  memberRepository: {
    findMany: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    count: vi.fn(),
  },
}))

import { dashboardService } from '../../src/services/domain/dashboard.service'
import { roleService } from '../../src/services/domain/role.service'
import { commentService } from '../../src/services/domain/comment.service'
import { memberService } from '../../src/services/domain/member.service'
import { dashboardRepository } from '../../../src/repositories/dashboard.repository'
import { roleRepository } from '../../../src/repositories/role.repository'
import { commentRepository } from '../../../src/repositories/comment.repository'
import { memberRepository } from '../../../src/repositories/member.repository'

describe('DashboardService', () => {
  beforeEach(() => vi.clearAllMocks())

  it('getStats 返回统计数据', async () => {
    vi.mocked(dashboardRepository.getStats).mockResolvedValue({
      articles: 100,
      users: 50,
      products: 30,
      comments: 200,
      views: 5000,
    } as any)
    const stats = await dashboardService.getStats()
    expect(stats.articles).toBe(100)
    expect(stats.views).toBe(5000)
  })
})

describe('RoleService', () => {
  beforeEach(() => vi.clearAllMocks())

  it('list 返回角色列表', async () => {
    vi.mocked(roleRepository.findMany).mockResolvedValue([
      { id: 'admin', name: '管理员' },
      { id: 'editor', name: '编辑' },
    ] as any)
    const roles = await roleService.list()
    expect(roles).toHaveLength(2)
  })

  it('create 创建角色', async () => {
    vi.mocked(roleRepository.create).mockResolvedValue({ id: 'new-role' } as any)
    await roleService.create({ name: '新角色' })
    expect(roleRepository.create).toHaveBeenCalledWith({ name: '新角色' })
  })

  it('setPermissions 设置权限', async () => {
    await roleService.setPermissions('admin', ['perm1', 'perm2'])
    expect(roleRepository.setPermissions).toHaveBeenCalledWith('admin', ['perm1', 'perm2'])
  })

  it('getPermissions 获取权限', async () => {
    vi.mocked(roleRepository.getPermissions).mockResolvedValue(['perm1', 'perm2'] as any)
    const perms = await roleService.getPermissions('admin')
    expect(perms).toHaveLength(2)
  })
})

describe('CommentService', () => {
  beforeEach(() => vi.clearAllMocks())

  it('list 返回评论列表', async () => {
    vi.mocked(commentRepository.findMany).mockResolvedValue([{ id: '1', content: 'Great!' }] as any)
    vi.mocked(commentRepository.count).mockResolvedValue(1)
    const result = await commentService.list({ page: 1, pageSize: 10 } as any)
    expect(result.items).toHaveLength(1)
  })

  it('create 创建评论', async () => {
    vi.mocked(commentRepository.create).mockResolvedValue({ id: '1' } as any)
    await commentService.create({ articleId: 'art-1', nickname: 'User', content: 'Nice!' } as any)
    expect(commentRepository.create).toHaveBeenCalled()
  })

  it('approve 审核评论', async () => {
    await commentService.approve('1')
    expect(commentRepository.approve).toHaveBeenCalledWith('1')
  })

  it('delete 删除评论', async () => {
    await commentService.delete('1')
    expect(commentRepository.delete).toHaveBeenCalledWith('1')
  })
})

describe('MemberService', () => {
  beforeEach(() => vi.clearAllMocks())

  it('list 返回分页成员', async () => {
    vi.mocked(memberRepository.findMany).mockResolvedValue([{ id: '1', nickname: 'Member' }] as any)
    vi.mocked(memberRepository.count).mockResolvedValue(1)
    const result = await memberService.list({ page: 1, pageSize: 10 })
    expect(result.items).toHaveLength(1)
  })

  it('create 创建成员', async () => {
    vi.mocked(memberRepository.create).mockResolvedValue({ id: '1' } as any)
    await memberService.create({ nickname: 'New Member', email: 'new@test.com' } as any)
    expect(memberRepository.create).toHaveBeenCalled()
  })

  it('delete 删除成员', async () => {
    await memberService.delete('1')
    expect(memberRepository.delete).toHaveBeenCalledWith('1')
  })
})

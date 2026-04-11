/**
 * Domain Services 测试 — Category, Tag, Config, Dashboard
 *
 * 通过 mock repository 隔离业务逻辑测试
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock 所有 repository
vi.mock('../../src/repositories/category.repository', () => ({
  categoryRepository: {
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    countArticlesInCategory: vi.fn(),
  },
}))

vi.mock('../../src/repositories/tag.repository', () => ({
  tagRepository: {
    findMany: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
  },
}))

vi.mock('../../src/repositories/config.repository', () => ({
  configRepository: {
    findAll: vi.fn(),
    upsertMany: vi.fn(),
  },
}))

vi.mock('../../src/repositories/dashboard.repository', () => ({
  dashboardRepository: {
    getOverview: vi.fn(),
    getTrends: vi.fn(),
  },
}))

import { categoryService } from '../../src/services/domain/category.service'
import { tagService } from '../../src/services/domain/tag.service'
import { configService } from '../../src/services/domain/config.service'
import { AppError } from '../../src/utils/errors'
import { categoryRepository } from '../../src/repositories/category.repository'
import { tagRepository } from '../../src/repositories/tag.repository'
import { configRepository } from '../../src/repositories/config.repository'

describe('CategoryService', () => {
  beforeEach(() => vi.clearAllMocks())

  it('list 返回树形结构', async () => {
    vi.mocked(categoryRepository.findMany).mockResolvedValue([
      { id: '1', parentId: null, name: 'Root' },
      { id: '2', parentId: '1', name: 'Child' },
      { id: '3', parentId: null, name: 'Root2' },
    ] as any)

    const tree = await categoryService.list()
    expect(tree).toHaveLength(2)
    expect(tree[0].children).toHaveLength(1)
    expect(tree[0].children[0].id).toBe('2')
    expect(tree[1].children).toHaveLength(0)
  })

  it('list 按类型过滤', async () => {
    vi.mocked(categoryRepository.findMany).mockResolvedValue([])
    await categoryService.list('article')
    expect(categoryRepository.findMany).toHaveBeenCalledWith({ type: 'article' })
  })

  it('create 自动生成 slug', async () => {
    vi.mocked(categoryRepository.create).mockResolvedValue({ id: '1' } as any)
    await categoryService.create({ name: 'My Category' })
    expect(categoryRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ slug: 'my-category', name: 'My Category' }),
    )
  })

  it('create 保留自定义 slug', async () => {
    vi.mocked(categoryRepository.create).mockResolvedValue({ id: '1' } as any)
    await categoryService.create({ name: 'Test', slug: 'custom-slug' })
    expect(categoryRepository.create).toHaveBeenCalledWith(expect.objectContaining({ slug: 'custom-slug' }))
  })

  it('delete 有文章时抛出冲突错误', async () => {
    vi.mocked(categoryRepository.countArticlesInCategory).mockResolvedValue(5)
    await expect(categoryService.delete('1')).rejects.toThrow(AppError)
    await expect(categoryService.delete('1')).rejects.toThrow('该分类下有文章')
  })

  it('delete 无文章时正常删除', async () => {
    vi.mocked(categoryRepository.countArticlesInCategory).mockResolvedValue(0)
    await categoryService.delete('1')
    expect(categoryRepository.delete).toHaveBeenCalledWith('1')
  })

  it('update 透传到 repository', async () => {
    vi.mocked(categoryRepository.update).mockResolvedValue({} as any)
    await categoryService.update('1', { name: 'Updated' })
    expect(categoryRepository.update).toHaveBeenCalledWith('1', { name: 'Updated' })
  })
})

describe('TagService', () => {
  beforeEach(() => vi.clearAllMocks())

  it('list 返回所有标签', async () => {
    vi.mocked(tagRepository.findMany).mockResolvedValue([{ id: '1', name: 'TypeScript' }] as any)
    const tags = await tagService.list()
    expect(tags).toHaveLength(1)
  })

  it('create 自动生成 slug', async () => {
    vi.mocked(tagRepository.create).mockResolvedValue({ id: '1' } as any)
    await tagService.create({ name: 'Hello World' })
    expect(tagRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ slug: 'hello-world', name: 'Hello World' }),
    )
  })

  it('delete 透传到 repository', async () => {
    await tagService.delete('1')
    expect(tagRepository.delete).toHaveBeenCalledWith('1')
  })
})

describe('ConfigService', () => {
  beforeEach(() => vi.clearAllMocks())

  it('getAll 返回所有配置', async () => {
    vi.mocked(configRepository.findAll).mockResolvedValue([{ key: 'site_name', value: 'Test' }] as any)
    const configs = await configService.getAll()
    expect(configs).toHaveLength(1)
  })

  it('upsert 转换为数组格式', async () => {
    await configService.upsert({ site_name: 'My Site', site_desc: 'Desc' })
    expect(configRepository.upsertMany).toHaveBeenCalledWith([
      { key: 'site_name', value: 'My Site' },
      { key: 'site_desc', value: 'Desc' },
    ])
  })
})

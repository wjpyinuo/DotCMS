/**
 * ArticleService 单元测试
 *
 * 测试业务逻辑层，mock Repository 隔离数据库依赖。
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock repository — 路径须匹配 article.service.ts 中的 import
vi.mock('../src/repositories/article.repository', () => ({
  articleRepository: {
    findManyPaginated: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    connectTags: vi.fn(),
    setTags: vi.fn(),
    updateMany: vi.fn(),
    incrementViewCount: vi.fn(),
  },
}))

// Mock cache
vi.mock('../src/services/cache', () => ({
  getRedisClient: () => null,
}))

// Mock search
vi.mock('../src/services/search', () => ({
  indexArticle: vi.fn(),
  removeArticleFromIndex: vi.fn(),
}))

import { articleService } from '../src/services/domain/article.service'
import { articleRepository } from '../src/repositories/article.repository'

const mockRepo = vi.mocked(articleRepository)

describe('ArticleService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // ===== list =====
  describe('list', () => {
    it('应调用 repository 查询已发布文章', async () => {
      mockRepo.findManyPaginated.mockResolvedValue({
        items: [{ id: '1', title: 'Test' }],
        total: 1,
        page: 1,
        pageSize: 20,
        totalPages: 1,
      })

      const result = await articleService.list({
        page: 1,
        pageSize: 20,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      })

      expect(mockRepo.findManyPaginated).toHaveBeenCalledOnce()
      const call = mockRepo.findManyPaginated.mock.calls[0][0]
      expect(call.where.status).toBe(1) // 默认只返回已发布
      expect(call.where.deletedAt).toBeNull()
      expect(result.items).toHaveLength(1)
    })

    it('应支持关键词搜索', async () => {
      mockRepo.findManyPaginated.mockResolvedValue({
        items: [], total: 0, page: 1, pageSize: 20, totalPages: 0,
      })

      await articleService.list({
        page: 1,
        pageSize: 20,
        keyword: 'test',
        sortBy: 'createdAt',
        sortOrder: 'desc',
      })

      const call = mockRepo.findManyPaginated.mock.calls[0][0]
      expect(call.where.OR).toBeDefined()
    })

    it('应支持分类筛选', async () => {
      mockRepo.findManyPaginated.mockResolvedValue({
        items: [], total: 0, page: 1, pageSize: 20, totalPages: 0,
      })

      await articleService.list({
        page: 1,
        pageSize: 20,
        categoryId: 'cat-123',
        sortBy: 'createdAt',
        sortOrder: 'desc',
      })

      const call = mockRepo.findManyPaginated.mock.calls[0][0]
      expect(call.where.categoryId).toBe('cat-123')
    })
  })

  // ===== getById =====
  describe('getById', () => {
    it('应返回已发布文章', async () => {
      mockRepo.findById.mockResolvedValue({
        id: 'art-1',
        status: 1,
        deletedAt: null,
        authorId: 'user-1',
        title: 'Published Article',
      })

      const result = await articleService.getById('art-1')

      expect(result).toBeDefined()
      expect(mockRepo.findById).toHaveBeenCalledWith('art-1')
      expect(mockRepo.incrementViewCount).toHaveBeenCalledWith('art-1')
    })

    it('对不存在的文章应抛出 404', async () => {
      mockRepo.findById.mockResolvedValue(null)

      await expect(articleService.getById('nonexistent'))
        .rejects.toThrow('文章不存在')
    })

    it('对已删除文章应抛出 404', async () => {
      mockRepo.findById.mockResolvedValue({
        id: 'art-1',
        status: 1,
        deletedAt: new Date(),
        authorId: 'user-1',
      })

      await expect(articleService.getById('art-1'))
        .rejects.toThrow('文章不存在')
    })

    it('未发布文章只有作者本人可见', async () => {
      mockRepo.findById.mockResolvedValue({
        id: 'art-1',
        status: 0,
        deletedAt: null,
        authorId: 'user-1',
      })

      // 作者本人可以查看
      const result = await articleService.getById('art-1', 'user-1')
      expect(result).toBeDefined()

      // 其他人不能查看
      await expect(articleService.getById('art-1', 'user-2'))
        .rejects.toThrow('文章不存在')

      // 未登录不能查看
      await expect(articleService.getById('art-1'))
        .rejects.toThrow('文章不存在')
    })
  })

  // ===== create =====
  describe('create', () => {
    it('应创建文章并关联标签', async () => {
      mockRepo.create.mockResolvedValue({ id: 'new-art' } as any)

      await articleService.create({
        title: 'New Article',
        content: '<p>Content</p>',
        tagIds: ['tag-1', 'tag-2'],
      }, 'user-1')

      expect(mockRepo.create).toHaveBeenCalledOnce()
      expect(mockRepo.connectTags).toHaveBeenCalledWith('new-art', ['tag-1', 'tag-2'])
    })

    it('应自动生成 slug', async () => {
      mockRepo.create.mockResolvedValue({ id: 'new-art' } as any)

      await articleService.create({
        title: 'Hello World 你好',
        content: '<p>Content</p>',
      }, 'user-1')

      const call = mockRepo.create.mock.calls[0][0]
      expect(call.slug).toBe('hello-world-你好')
    })

    it('应使用自定义 slug', async () => {
      mockRepo.create.mockResolvedValue({ id: 'new-art' } as any)

      await articleService.create({
        title: 'Hello',
        slug: 'custom-slug',
        content: '<p>Content</p>',
      }, 'user-1')

      const call = mockRepo.create.mock.calls[0][0]
      expect(call.slug).toBe('custom-slug')
    })
  })

  // ===== update =====
  describe('update', () => {
    it('对不存在的文章应抛出 404', async () => {
      mockRepo.findById.mockResolvedValue(null)

      await expect(articleService.update('nonexistent', { title: 'Updated' }))
        .rejects.toThrow('文章不存在')
    })

    it('应更新文章并替换标签', async () => {
      mockRepo.findById.mockResolvedValue({ id: 'art-1', status: 0 })
      mockRepo.update.mockResolvedValue({ id: 'art-1' } as any)

      await articleService.update('art-1', {
        title: 'Updated',
        tagIds: ['new-tag'],
      })

      expect(mockRepo.update).toHaveBeenCalledOnce()
      expect(mockRepo.setTags).toHaveBeenCalledWith('art-1', ['new-tag'])
    })

    it('发布时应自动设置发布时间', async () => {
      mockRepo.findById.mockResolvedValue({ id: 'art-1', status: 0 })
      mockRepo.update.mockResolvedValue({ id: 'art-1' } as any)

      await articleService.update('art-1', { status: 1 })

      const call = mockRepo.update.mock.calls[0][1]
      expect(call.publishedAt).toBeInstanceOf(Date)
    })
  })

  // ===== batch =====
  describe('batch', () => {
    it('空 ID 列表应抛出错误', async () => {
      await expect(articleService.batch({ ids: [], action: 'publish' }))
        .rejects.toThrow('请选择文章')
    })

    it('无效 UUID 应抛出错误', async () => {
      await expect(articleService.batch({ ids: ['not-a-uuid'], action: 'publish' }))
        .rejects.toThrow('ID 格式不正确')
    })

    it('publish 应调用 updateMany', async () => {
      mockRepo.updateMany.mockResolvedValue({ count: 2 })

      const count = await articleService.batch({
        ids: ['550e8400-e29b-41d4-a716-446655440000', '6ba7b810-9dad-11d1-80b4-00c04fd430c8'],
        action: 'publish',
      })

      expect(count).toBe(2)
      expect(mockRepo.updateMany).toHaveBeenCalledOnce()
    })

    it('setCategory 需要有效的分类 ID', async () => {
      await expect(articleService.batch({
        ids: ['550e8400-e29b-41d4-a716-446655440000'],
        action: 'setCategory',
        value: 'bad-id',
      })).rejects.toThrow('分类 ID 不正确')
    })
  })
})

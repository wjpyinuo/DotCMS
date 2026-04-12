/**
 * Article Service 集成测试
 *
 * 使用 Prisma 内存级 mock 测试完整业务流程：
 * 创建 → 查询 → 更新 → 软删除 → 恢复 → 批量操作
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock 必须在 factory 中定义（vi.mock 会被提升）
vi.mock('@dotcms/db', () => {
  const mock = {
    article: {
      create: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    articleTag: {
      createMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    $transaction: vi.fn((fn: any) => fn(mock)),
  }
  return { prisma: mock }
})

vi.mock('../../src/utils/sanitize', () => ({
  sanitizeHtml: (s: string) => s,
  sanitizeText: (s: string) => s,
}))

vi.mock('../../src/services/search', () => ({
  indexArticle: vi.fn(),
  removeArticleFromIndex: vi.fn(),
}))

vi.mock('../../src/utils/safe-async', () => ({
  fireAndForget: (fn: any) => {
    try {
      fn?.()
    } catch {
      /* test mock */
    }
  },
}))

import { articleService } from '../../src/services/domain/article.service'
import { AppError } from '../../src/utils/errors'
import { prisma } from '@dotcms/db'

const prismaMock = prisma as any

const mockArticle = {
  id: '01HQX7Y8Z9A0B1C2D3E4F5G6H7',
  title: '测试文章',
  slug: 'test-article',
  excerpt: '摘要',
  content: '<p>内容</p>',
  cover: 'https://example.com/cover.jpg',
  categoryId: '01HQX7Y8Z9A0B1C2D3E4F5G6H8',
  authorId: '01HQX7Y8Z9A0B1C2D3E4F5G6H9',
  status: 1,
  isTop: false,
  isRecommend: false,
  seoTitle: '',
  seoKeywords: '',
  seoDesc: '',
  viewCount: 0,
  publishedAt: new Date(),
  deletedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  category: { id: '01HQX7Y8Z9A0B1C2D3E4F5G6H8', name: '默认分类', slug: 'default' },
  author: { id: '01HQX7Y8Z9A0B1C2D3E4F5G6H9', nickname: 'Admin', avatar: '' },
  tags: [],
}

describe('ArticleService 集成测试', () => {
  beforeEach(() => vi.clearAllMocks())

  describe('创建文章', () => {
    it('成功创建文章', async () => {
      prismaMock.article.create.mockResolvedValue(mockArticle)
      prismaMock.articleTag.createMany.mockResolvedValue({ count: 0 })

      const result = await articleService.create(
        {
          title: '测试文章',
          content: '<p>内容</p>',
          categoryId: '01HQX7Y8Z9A0B1C2D3E4F5G6H8',
        },
        '01HQX7Y8Z9A0B1C2D3E4F5G6H9',
      )

      expect(prismaMock.article.create).toHaveBeenCalledOnce()
      expect(result.title).toBe('测试文章')
    })

    it('标题为空时抛出验证错误', async () => {
      await expect(articleService.create({ title: '', content: '<p>test</p>' }, 'user-1')).rejects.toThrow()
    })

    it('带标签创建文章', async () => {
      prismaMock.article.create.mockResolvedValue(mockArticle)
      prismaMock.articleTag.createMany.mockResolvedValue({ count: 2 })

      await articleService.create(
        {
          title: '带标签文章',
          content: '<p>内容</p>',
          tagIds: ['tag-1', 'tag-2'],
        },
        'user-1',
      )

      expect(prismaMock.articleTag.createMany).toHaveBeenCalledWith({
        data: expect.arrayContaining([
          expect.objectContaining({ tagId: 'tag-1' }),
          expect.objectContaining({ tagId: 'tag-2' }),
        ]),
        skipDuplicates: true,
      })
    })
  })

  describe('查询文章', () => {
    it('列表查询返回分页数据', async () => {
      prismaMock.article.findMany.mockResolvedValue([mockArticle])
      prismaMock.article.count.mockResolvedValue(1)

      const result = await articleService.list(
        { page: 1, pageSize: 20, sortBy: 'createdAt', sortOrder: 'desc' },
        { publishedOnly: true },
      )

      expect(result.items).toHaveLength(1)
      expect(result.pagination.total).toBe(1)
      expect(result.pagination.page).toBe(1)
    })

    it('按分类过滤', async () => {
      prismaMock.article.findMany.mockResolvedValue([])
      prismaMock.article.count.mockResolvedValue(0)

      await articleService.list(
        {
          page: 1,
          pageSize: 20,
          categoryId: '01HQX7Y8Z9A0B1C2D3E4F5G6H8',
          sortBy: 'createdAt',
          sortOrder: 'desc',
        },
        { publishedOnly: true },
      )

      expect(prismaMock.article.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            categoryId: '01HQX7Y8Z9A0B1C2D3E4F5G6H8',
          }),
        }),
      )
    })

    it('关键词搜索', async () => {
      prismaMock.article.findMany.mockResolvedValue([mockArticle])
      prismaMock.article.count.mockResolvedValue(1)

      await articleService.list(
        { page: 1, pageSize: 20, keyword: '测试', sortBy: 'createdAt', sortOrder: 'desc' },
        { publishedOnly: true },
      )

      expect(prismaMock.article.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              expect.objectContaining({ title: expect.any(Object) }),
              expect.objectContaining({ excerpt: expect.any(Object) }),
            ]),
          }),
        }),
      )
    })

    it('获取单篇文章', async () => {
      prismaMock.article.findFirst.mockResolvedValue(mockArticle)

      const result = await articleService.getById('01HQX7Y8Z9A0B1C2D3E4F5G6H7')

      expect(result).toBeDefined()
      expect(result.id).toBe('01HQX7Y8Z9A0B1C2D3E4F5G6H7')
    })

    it('文章不存在时抛出 404', async () => {
      prismaMock.article.findFirst.mockResolvedValue(null)

      await expect(articleService.getById('non-existent')).rejects.toThrow(AppError)
    })
  })

  describe('更新文章', () => {
    it('成功更新文章标题', async () => {
      prismaMock.article.findFirst.mockResolvedValue(mockArticle)
      prismaMock.article.update.mockResolvedValue({ ...mockArticle, title: '新标题' })
      prismaMock.articleTag.deleteMany.mockResolvedValue({ count: 0 })
      prismaMock.articleTag.createMany.mockResolvedValue({ count: 0 })

      const result = await articleService.update('01HQX7Y8Z9A0B1C2D3E4F5G6H7', { title: '新标题' })

      expect(prismaMock.article.update).toHaveBeenCalled()
      expect(result.title).toBe('新标题')
    })

    it('文章不存在时更新失败', async () => {
      prismaMock.article.findFirst.mockResolvedValue(null)

      await expect(articleService.update('non-existent', { title: 'x' })).rejects.toThrow(AppError)
    })
  })

  describe('软删除与恢复', () => {
    it('软删除文章', async () => {
      prismaMock.article.findFirst.mockResolvedValue(mockArticle)
      prismaMock.article.update.mockResolvedValue({ ...mockArticle, deletedAt: new Date() })

      await articleService.softDelete('01HQX7Y8Z9A0B1C2D3E4F5G6H7')

      expect(prismaMock.article.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ deletedAt: expect.any(Date) }),
        }),
      )
    })

    it('恢复已删除文章', async () => {
      prismaMock.article.findFirst.mockResolvedValue({ ...mockArticle, deletedAt: new Date() })
      prismaMock.article.update.mockResolvedValue({ ...mockArticle, deletedAt: null })

      await articleService.restore('01HQX7Y8Z9A0B1C2D3E4F5G6H7')

      expect(prismaMock.article.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ deletedAt: null }),
        }),
      )
    })
  })
})

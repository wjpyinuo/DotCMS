/**
 * Article Service 测试 — 核心业务逻辑
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../src/repositories/article.repository', () => ({
  articleRepository: {
    findMany: vi.fn(),
    findById: vi.fn(),
    findBySlug: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    softDelete: vi.fn(),
    restore: vi.fn(),
    count: vi.fn(),
  },
}))

vi.mock('../search', () => ({
  indexArticle: vi.fn(),
  removeArticleFromIndex: vi.fn(),
}))

import { ArticleService } from '../../src/services/domain/article.service'
import { AppError } from '../../src/utils/errors'
import { articleRepository } from '../../../src/repositories/article.repository'

describe('ArticleService', () => {
  let service: ArticleService

  beforeEach(() => {
    vi.clearAllMocks()
    service = new ArticleService()
  })

  describe('list', () => {
    it('返回分页文章列表', async () => {
      vi.mocked(articleRepository.findMany).mockResolvedValue([
        { id: '1', title: 'Article 1', createdAt: new Date() },
      ] as any)
      vi.mocked(articleRepository.count).mockResolvedValue(1)

      const result = await service.list({ page: 1, pageSize: 10, sortBy: 'createdAt', sortOrder: 'desc' })
      expect(result.items).toHaveLength(1)
      expect(result.pagination.total).toBe(1)
    })

    it('默认分页参数', async () => {
      vi.mocked(articleRepository.findMany).mockResolvedValue([])
      vi.mocked(articleRepository.count).mockResolvedValue(0)

      await service.list({ page: 1, pageSize: 20, sortBy: 'createdAt', sortOrder: 'desc' })
      expect(articleRepository.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 0, take: 20 }))
    })

    it('翻页计算正确', async () => {
      vi.mocked(articleRepository.findMany).mockResolvedValue([])
      vi.mocked(articleRepository.count).mockResolvedValue(0)

      await service.list({ page: 3, pageSize: 10, sortBy: 'createdAt', sortOrder: 'desc' })
      expect(articleRepository.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 10 }))
    })
  })

  describe('create', () => {
    it('自动生成 slug', async () => {
      vi.mocked(articleRepository.create).mockResolvedValue({ id: '1' } as any)
      await service.create({
        title: 'Hello World',
        content: '<p>Content</p>',
      } as any)
      expect(articleRepository.create).toHaveBeenCalledWith(expect.objectContaining({ slug: 'hello-world' }))
    })

    it('清洗 HTML 内容', async () => {
      vi.mocked(articleRepository.create).mockResolvedValue({ id: '1' } as any)
      await service.create({
        title: 'Test',
        content: '<script>alert(1)</script><p>Safe</p>',
      } as any)
      const call = vi.mocked(articleRepository.create).mock.calls[0][0]
      expect(call.content).not.toContain('<script')
      expect(call.content).toContain('<p>Safe</p>')
    })

    it('保留自定义 slug', async () => {
      vi.mocked(articleRepository.create).mockResolvedValue({ id: '1' } as any)
      await service.create({
        title: 'Test',
        content: '<p>OK</p>',
        slug: 'my-custom-slug',
      } as any)
      expect(articleRepository.create).toHaveBeenCalledWith(expect.objectContaining({ slug: 'my-custom-slug' }))
    })
  })

  describe('getById', () => {
    it('找到文章返回详情', async () => {
      vi.mocked(articleRepository.findById).mockResolvedValue({
        id: '1',
        title: 'Found',
      } as any)
      const result = await service.getById('1')
      expect(result.title).toBe('Found')
    })

    it('文章不存在抛出 404', async () => {
      vi.mocked(articleRepository.findById).mockResolvedValue(null)
      await expect(service.getById('nonexistent')).rejects.toThrow(AppError)
    })
  })

  describe('softDelete', () => {
    it('软删除文章', async () => {
      vi.mocked(articleRepository.softDelete).mockResolvedValue(undefined)
      await service.softDelete('1')
      expect(articleRepository.softDelete).toHaveBeenCalledWith('1')
    })
  })

  describe('restore', () => {
    it('恢复已删除文章', async () => {
      vi.mocked(articleRepository.restore).mockResolvedValue(undefined)
      await service.restore('1')
      expect(articleRepository.restore).toHaveBeenCalledWith('1')
    })
  })
})

/**
 * Page Service — 单元测试
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { PageService } from '../../src/services/domain/page.service'

// Mock the repository
vi.mock('../../src/repositories/page.repository', () => ({
  pageRepository: {
    findMany: vi.fn(),
    count: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}))

vi.mock('../../src/utils/sanitize', () => ({
  sanitizeHtml: (s: string) => s,
  sanitizeText: (s: string) => s,
}))

import { pageRepository } from '../../src/repositories/page.repository'

describe('PageService', () => {
  let service: PageService

  beforeEach(() => {
    vi.clearAllMocks()
    service = new PageService()
  })

  describe('list()', () => {
    it('应返回分页结果', async () => {
      const mockItems = [{ id: '1', title: 'Test Page', slug: 'test' }]
      vi.mocked(pageRepository.findMany).mockResolvedValue(mockItems as any)
      vi.mocked(pageRepository.count).mockResolvedValue(1)

      const result = await service.list(1, 10)

      expect(result.items).toEqual(mockItems)
      expect(result.pagination).toEqual({ page: 1, pageSize: 10, total: 1, totalPages: 1 })
      expect(pageRepository.findMany).toHaveBeenCalledWith({ status: 1 }, 0, 10)
    })

    it('应计算正确的 totalPages', async () => {
      vi.mocked(pageRepository.findMany).mockResolvedValue([])
      vi.mocked(pageRepository.count).mockResolvedValue(25)

      const result = await service.list(1, 10)

      expect(result.pagination.totalPages).toBe(3)
    })
  })

  describe('getById()', () => {
    it('应返回页面', async () => {
      const mockPage = { id: '1', title: 'Test' }
      vi.mocked(pageRepository.findById).mockResolvedValue(mockPage as any)

      const result = await service.getById('1')

      expect(result).toEqual(mockPage)
    })

    it('不存在时应抛出 404', async () => {
      vi.mocked(pageRepository.findById).mockResolvedValue(null)

      await expect(service.getById('nonexistent')).rejects.toThrow('页面不存在')
    })
  })

  describe('create()', () => {
    it('应清理输入并自动生成 slug', async () => {
      const mockPage = { id: '1', title: 'Hello World', slug: 'hello-world' }
      vi.mocked(pageRepository.create).mockResolvedValue(mockPage as any)

      const result = await service.create({ title: 'Hello World', content: '<p>Test</p>' })

      expect(pageRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Hello World',
          slug: 'hello-world',
        }),
      )
    })

    it('应使用提供的 slug', async () => {
      vi.mocked(pageRepository.create).mockResolvedValue({} as any)

      await service.create({ title: 'Test', content: 'x', slug: 'custom-slug' })

      expect(pageRepository.create).toHaveBeenCalledWith(expect.objectContaining({ slug: 'custom-slug' }))
    })
  })

  describe('delete()', () => {
    it('应调用 repository.delete', async () => {
      vi.mocked(pageRepository.delete).mockResolvedValue({} as any)

      await service.delete('1')

      expect(pageRepository.delete).toHaveBeenCalledWith('1')
    })
  })
})

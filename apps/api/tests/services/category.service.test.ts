/**
 * Category Service — 单元测试
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CategoryService } from '../../src/services/domain/category.service'

vi.mock('../../src/repositories/category.repository', () => ({
  categoryRepository: {
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    countArticlesInCategory: vi.fn(),
  },
}))

import { categoryRepository } from '../../src/repositories/category.repository'

describe('CategoryService', () => {
  let service: CategoryService

  beforeEach(() => {
    vi.clearAllMocks()
    service = new CategoryService()
  })

  describe('list()', () => {
    it('应构建树形结构', async () => {
      const flat = [
        { id: '1', parentId: null, name: 'Root' },
        { id: '2', parentId: '1', name: 'Child' },
        { id: '3', parentId: '1', name: 'Child2' },
      ]
      vi.mocked(categoryRepository.findMany).mockResolvedValue(flat as any)

      const tree = await service.list()

      expect(tree).toHaveLength(1)
      expect(tree[0].children).toHaveLength(2)
    })

    it('应按 type 过滤', async () => {
      vi.mocked(categoryRepository.findMany).mockResolvedValue([])

      await service.list('blog')

      expect(categoryRepository.findMany).toHaveBeenCalledWith({ type: 'blog' })
    })
  })

  describe('create()', () => {
    it('应自动生成 slug', async () => {
      vi.mocked(categoryRepository.create).mockResolvedValue({} as any)

      await service.create({ name: '我的分类' })

      expect(categoryRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ name: '我的分类', slug: '我的分类' })
      )
    })
  })

  describe('delete()', () => {
    it('有文章时应拒绝删除', async () => {
      vi.mocked(categoryRepository.countArticlesInCategory).mockResolvedValue(5)

      await expect(service.delete('1')).rejects.toThrow('该分类下有文章，无法删除')
    })

    it('无文章时应删除', async () => {
      vi.mocked(categoryRepository.countArticlesInCategory).mockResolvedValue(0)
      vi.mocked(categoryRepository.delete).mockResolvedValue({} as any)

      await service.delete('1')

      expect(categoryRepository.delete).toHaveBeenCalledWith('1')
    })
  })
})

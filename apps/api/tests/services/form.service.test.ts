/**
 * Form Service — 单元测试
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { FormService } from '../../src/services/domain/form.service'

vi.mock('../../src/repositories/form.repository', () => ({
  formRepository: {
    findMany: vi.fn(),
    findBySlug: vi.fn(),
    create: vi.fn(),
    createSubmission: vi.fn(),
    findSubmissions: vi.fn(),
    countSubmissions: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}))

import { formRepository } from '../../src/repositories/form.repository'

describe('FormService', () => {
  let service: FormService

  beforeEach(() => {
    vi.clearAllMocks()
    service = new FormService()
  })

  describe('submit()', () => {
    it('表单不存在时应抛出 404', async () => {
      vi.mocked(formRepository.findBySlug).mockResolvedValue(null)

      await expect(service.submit('nonexistent', {})).rejects.toThrow('表单不存在')
    })

    it('应创建提交记录', async () => {
      vi.mocked(formRepository.findBySlug).mockResolvedValue({ id: 'form-1', slug: 'contact' } as any)
      vi.mocked(formRepository.createSubmission).mockResolvedValue({} as any)

      await service.submit('contact', { name: 'Test', email: 'test@test.com' })

      expect(formRepository.createSubmission).toHaveBeenCalledWith({
        formId: 'form-1',
        data: JSON.stringify({ name: 'Test', email: 'test@test.com' }),
      })
    })
  })

  describe('listSubmissions()', () => {
    it('应返回分页结果', async () => {
      vi.mocked(formRepository.findSubmissions).mockResolvedValue([{ id: '1' }] as any)
      vi.mocked(formRepository.countSubmissions).mockResolvedValue(15)

      const result = await service.listSubmissions('form-1', 1)

      expect(result.pagination.totalPages).toBe(1)
      expect(result.pagination.total).toBe(15)
    })
  })
})

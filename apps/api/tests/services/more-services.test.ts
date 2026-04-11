/**
 * Form, Lottery, Navigation, Link, SEO, Media domain services 测试
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../src/repositories/form.repository', () => ({
  formRepository: {
    findMany: vi.fn(),
    findBySlug: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    createSubmission: vi.fn(),
    findSubmissions: vi.fn(),
    countSubmissions: vi.fn(),
  },
}))

vi.mock('../../src/repositories/navigation.repository', () => ({
  navigationRepository: {
    findMany: vi.fn(),
    findByLocation: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}))

vi.mock('../../src/repositories/link.repository', () => ({
  linkRepository: {
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}))

import { formService } from '../../src/services/domain/form.service'
import { AppError } from '../../src/utils/errors'
import { formRepository } from '../../../src/repositories/form.repository'

describe('FormService', () => {
  beforeEach(() => vi.clearAllMocks())

  it('list 返回所有表单', async () => {
    vi.mocked(formRepository.findMany).mockResolvedValue([{ id: '1', name: 'Contact' }] as any)
    const result = await formService.list()
    expect(result).toHaveLength(1)
  })

  it('create 将 fields 序列化为 JSON', async () => {
    vi.mocked(formRepository.create).mockResolvedValue({ id: '1' } as any)
    await formService.create({
      name: 'Contact Form',
      slug: 'contact',
      fields: [{ type: 'text', name: 'email', required: true }],
    })
    expect(formRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        fields: JSON.stringify([{ type: 'text', name: 'email', required: true }]),
      }),
    )
  })

  it('submit 表单不存在抛出 404', async () => {
    vi.mocked(formRepository.findBySlug).mockResolvedValue(null)
    await expect(formService.submit('nonexistent', {})).rejects.toThrow(AppError)
  })

  it('submit 表单存在时创建提交', async () => {
    vi.mocked(formRepository.findBySlug).mockResolvedValue({ id: 'form-1', name: 'Contact' } as any)
    vi.mocked(formRepository.createSubmission).mockResolvedValue({ id: 'sub-1' } as any)
    await formService.submit('contact', { email: 'test@test.com' })
    expect(formRepository.createSubmission).toHaveBeenCalledWith({
      formId: 'form-1',
      data: JSON.stringify({ email: 'test@test.com' }),
    })
  })

  it('listSubmissions 返回分页结果', async () => {
    vi.mocked(formRepository.findSubmissions).mockResolvedValue([{ id: '1' }] as any)
    vi.mocked(formRepository.countSubmissions).mockResolvedValue(50 as any)
    const result = await formService.listSubmissions('form-1', 2)
    expect(result.pagination.page).toBe(2)
    expect(result.pagination.total).toBe(50)
    expect(result.pagination.totalPages).toBe(3) // ceil(50/20)
    expect(formRepository.findSubmissions).toHaveBeenCalledWith('form-1', 20, 20)
  })
})

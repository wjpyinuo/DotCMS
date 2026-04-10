/**
 * Form Service — 表单业务逻辑层
 */
import { AppError } from '../../utils/errors'
import { formRepository } from '../../repositories/form.repository'

export class FormService {
  async list() {
    return formRepository.findMany()
  }

  async create(input: { name: string; slug: string; fields: unknown[]; description?: string }) {
    return formRepository.create({ ...input, fields: JSON.stringify(input.fields) })
  }

  async update(id: string, data: Record<string, unknown>) {
    return formRepository.update(id, data)
  }

  async delete(id: string) {
    await formRepository.delete(id)
  }

  async submit(slug: string, data: Record<string, unknown>) {
    const form = await formRepository.findBySlug(slug)
    if (!form) throw AppError.notFound('表单不存在')
    return formRepository.createSubmission({ formId: form.id, data: JSON.stringify(data) })
  }

  async listSubmissions(id: string, page: number) {
    const pageSize = 20
    const [items, total] = await Promise.all([
      formRepository.findSubmissions(id, (page - 1) * pageSize, pageSize),
      formRepository.countSubmissions(id),
    ])
    return { items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } }
  }
}

export const formService = new FormService()

/**
 * Form Repository — 表单数据访问层
 */
import { prisma } from '@dotcms/db'

export class FormRepository {
  async findMany(where: Record<string, unknown> = {}) {
    return prisma.form.findMany({ where, orderBy: { createdAt: 'desc' } })
  }

  async findById(id: string) {
    return prisma.form.findUnique({ where: { id } })
  }

  async findBySlug(slug: string) {
    return prisma.form.findUnique({ where: { slug } })
  }

  async create(data: Record<string, unknown>) {
    return prisma.form.create({ data })
  }

  async update(id: string, data: Record<string, unknown>) {
    return prisma.form.update({ where: { id }, data })
  }

  async delete(id: string) {
    return prisma.form.delete({ where: { id } })
  }

  async createSubmission(data: { formId: string; data: string }) {
    return prisma.formSubmission.create({ data })
  }

  async findSubmissions(formId: string, skip: number, take: number) {
    return prisma.formSubmission.findMany({ where: { formId }, orderBy: { createdAt: 'desc' }, skip, take })
  }

  async countSubmissions(formId: string) {
    return prisma.formSubmission.count({ where: { formId } })
  }
}

export const formRepository = new FormRepository()

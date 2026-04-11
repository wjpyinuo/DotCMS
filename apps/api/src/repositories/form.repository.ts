/**
 * Form Repository — 表单数据访问层
 */
import { prisma } from '@dotcms/db'
import type { PrismaClient } from '@prisma/client'

export class FormRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}
  async findMany(where: Record<string, unknown> = {}) {
    return this._prisma.form.findMany({ where, orderBy: { createdAt: 'desc' } })
  }

  async findById(id: string) {
    return this._prisma.form.findUnique({ where: { id } })
  }

  async findBySlug(slug: string) {
    return this._prisma.form.findUnique({ where: { slug } })
  }

  async create(data: Record<string, unknown>) {
    return this._prisma.form.create({ data })
  }

  async update(id: string, data: Record<string, unknown>) {
    return this._prisma.form.update({ where: { id }, data })
  }

  async delete(id: string) {
    return this._prisma.form.delete({ where: { id } })
  }

  async createSubmission(data: { formId: string; data: string }) {
    return this._prisma.formSubmission.create({ data })
  }

  async findSubmissions(formId: string, skip: number, take: number) {
    return this._prisma.formSubmission.findMany({ where: { formId }, orderBy: { createdAt: 'desc' }, skip, take })
  }

  async countSubmissions(formId: string) {
    return this._prisma.formSubmission.count({ where: { formId } })
  }
}

export const formRepository = new FormRepository()

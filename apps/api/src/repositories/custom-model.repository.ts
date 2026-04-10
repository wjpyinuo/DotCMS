/**
 * Custom Model Repository — 自定义内容模型数据访问层
 */
import { prisma } from '@dotcms/db'
import type { Prisma } from '@prisma/client'

export const contentModelRepository = {
  findAllWithCounts() {
    return prisma.contentModel.findMany({
      include: { _count: { select: { entries: true, fields: true } }, fields: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    })
  },

  create(data: { name: string; slug: string; description?: string; icon?: string }) {
    return prisma.contentModel.create({ data })
  },

  update(id: string, data: Prisma.ContentModelUpdateInput) {
    return prisma.contentModel.update({ where: { id }, data })
  },

  delete(id: string) {
    return prisma.contentModel.delete({ where: { id } })
  },
}

export const contentModelFieldRepository = {
  findByModel(modelId: string) {
    return prisma.contentModelField.findMany({ where: { modelId }, orderBy: { sortOrder: 'asc' } })
  },

  create(data: Prisma.ContentModelFieldCreateInput) {
    return prisma.contentModelField.create({ data })
  },

  delete(id: string) {
    return prisma.contentModelField.delete({ where: { id } })
  },

  deleteByModel(modelId: string) {
    return prisma.contentModelField.deleteMany({ where: { modelId } })
  },

  createMany(data: Prisma.ContentModelFieldCreateManyInput[]) {
    return prisma.contentModelField.createMany({ data })
  },
}

export const contentEntryRepository = {
  findPaginated(modelId: string, page: number, pageSize = 20) {
    return Promise.all([
      prisma.contentEntry.findMany({ where: { modelId }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      prisma.contentEntry.count({ where: { modelId } }),
    ]).then(([items, total]) => ({ items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) }))
  },

  create(data: { modelId: string; data: string }) {
    return prisma.contentEntry.create({ data })
  },

  update(id: string, data: { data: string }) {
    return prisma.contentEntry.update({ where: { id }, data: { ...data, updatedAt: new Date() } })
  },

  delete(id: string) {
    return prisma.contentEntry.delete({ where: { id } })
  },
}

/**
 * Custom Model Repository — 自定义内容模型数据访问层
 */
import { prisma } from '@dotcms/db'
import type { Prisma } from '@prisma/client'

export class ContentModelRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}

  findAllWithCounts() {
    return this._prisma.contentModel.findMany({
      include: { _count: { select: { entries: true, fields: true } }, fields: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    })
  }

  create(data: { name: string; slug: string; description?: string; icon?: string }) {
    return this._prisma.contentModel.create({ data })
  }

  update(id: string, data: Prisma.ContentModelUpdateInput) {
    return this._prisma.contentModel.update({ where: { id }, data })
  }

  delete(id: string) {
    return this._prisma.contentModel.delete({ where: { id } })
  }
}

export class ContentModelFieldRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}

  findByModel(modelId: string) {
    return this._prisma.contentModelField.findMany({ where: { modelId }, orderBy: { sortOrder: 'asc' } })
  }

  create(data: Prisma.ContentModelFieldCreateInput) {
    return this._prisma.contentModelField.create({ data })
  }

  delete(id: string) {
    return this._prisma.contentModelField.delete({ where: { id } })
  }

  deleteByModel(modelId: string) {
    return this._prisma.contentModelField.deleteMany({ where: { modelId } })
  }

  createMany(data: Prisma.ContentModelFieldCreateManyInput[]) {
    return this._prisma.contentModelField.createMany({ data })
  }
}

export class ContentEntryRepository {
  constructor(protected readonly _prisma: typeof prisma = prisma) {}

  findPaginated(modelId: string, page: number, pageSize = 20) {
    return Promise.all([
      this._prisma.contentEntry.findMany({
        where: { modelId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this._prisma.contentEntry.count({ where: { modelId } }),
    ]).then(([items, total]) => ({ items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) }))
  }

  create(data: { modelId: string; data: string }) {
    return this._prisma.contentEntry.create({ data })
  }

  update(id: string, data: { data: string }) {
    return this._prisma.contentEntry.update({ where: { id }, data: { ...data, updatedAt: new Date() } })
  }

  delete(id: string) {
    return this._prisma.contentEntry.delete({ where: { id } })
  }
}

// Backward compat
export const contentModelRepository = new ContentModelRepository()
export const contentModelFieldRepository = new ContentModelFieldRepository()
export const contentEntryRepository = new ContentEntryRepository()

export const customModelRepository = contentModelRepository

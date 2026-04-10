import { AppError } from '../../../utils/errors'
export class LogService {
  async list(page: number, pageSize = 20) {
    // Log repository doesn't exist in a standard way, use direct query
    const { prisma } = await import('@dotcms/db')
    const [items, total] = await Promise.all([
      prisma.operationLog.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      prisma.operationLog.count(),
    ])
    return { items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } }
  }
}
export const logService = new LogService()

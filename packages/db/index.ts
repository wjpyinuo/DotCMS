export { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as { prisma: any }

export const prisma = globalForPrisma.prisma ?? new (await import('@prisma/client')).PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['query', 'warn', 'error'] : ['error'],
})

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

export default prisma

import { Hono } from 'hono'
import { authGuard } from '../middleware/auth'
import { AppError } from '../utils/errors'

export const mediaRoutes = new Hono()
  .get('/', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const page = Number(c.req.query('page') ?? 1)
    const pageSize = Number(c.req.query('pageSize') ?? 20)
    const type = c.req.query('type') // image, video, doc

    const where: any = {}
    if (type) where.mimeType = type === 'image' ? { startsWith: 'image/' } : { not: { startsWith: 'image/' } }

    const [items, total] = await Promise.all([
      prisma.media.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      prisma.media.count({ where }),
    ])
    return c.json({ code: 200, data: { items, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } } })
  })

  .post('/upload', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const user = c.get('user')
    const body = await c.req.parseBody()
    const file = body['file'] as File

    if (!file) throw AppError.badRequest('请选择文件')

    // 保存文件
    const { nanoid } = await import('nanoid')
    const path = await import('node:path')
    const fs = await import('node:fs/promises')

    const ext = path.extname(file.name)
    const filename = `${nanoid(16)}${ext}`
    const uploadDir = process.env.UPLOAD_DIR || './uploads'
    await fs.mkdir(uploadDir, { recursive: true })

    const buffer = Buffer.from(await file.arrayBuffer())
    await fs.writeFile(path.join(uploadDir, filename), buffer)

    // 如果是图片，获取尺寸
    let width: number | null = null
    let height: number | null = null
    if (file.type.startsWith('image/')) {
      try {
        const sharp = (await import('sharp')).default
        const meta = await sharp(buffer).metadata()
        width = meta.width ?? null
        height = meta.height ?? null
      } catch { /* 忽略 */ }
    }

    const media = await prisma.media.create({
      data: {
        filename,
        originalName: file.name,
        mimeType: file.type,
        size: buffer.length,
        url: `/uploads/${filename}`,
        width,
        height,
        uploaderId: user.id,
      },
    })

    return c.json({ code: 201, message: '上传成功', data: media }, 201)
  })

  .delete('/:id', authGuard, async (c) => {
    const { prisma } = await import('@dotcms/db')
    const id = c.req.param('id')
    const media = await prisma.media.findUnique({ where: { id } })
    if (!media) throw AppError.notFound('文件不存在')

    // 删除物理文件
    const fs = await import('node:fs/promises')
    const filePath = (process.env.UPLOAD_DIR || './uploads') + '/' + media.filename
    await fs.unlink(filePath).catch(() => {})

    await prisma.media.delete({ where: { id } })
    return c.json({ code: 200, message: '删除成功' })
  })

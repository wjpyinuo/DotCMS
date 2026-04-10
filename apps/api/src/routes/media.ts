import { prisma } from '@dotcms/db'
import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import { authGuard, requirePermission } from '../middleware/auth'
import { logger } from '../utils/logger'
import { AppError } from '../utils/errors'
import { getStorageDriver, generateSafeFilename } from '../services/storage'

// ==================== 上传安全配置 ====================

/** 允许的 MIME 类型及其对应的扩展名 */
const ALLOWED_TYPES: Record<string, string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/gif': ['.gif'],
  'image/webp': ['.webp'],
  'image/svg+xml': ['.svg'],
  'video/mp4': ['.mp4'],
  'application/pdf': ['.pdf'],
  'application/zip': ['.zip'],
  'application/msword': ['.doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'application/vnd.ms-excel': ['.xls'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
}

/** 危险扩展名黑名单（即使 MIME 匹配也不能上传） */
const BLOCKED_EXTENSIONS = new Set([
  '.exe', '.bat', '.cmd', '.com', '.msi', '.scr', '.pif',
  '.sh', '.bash', '.csh', '.ksh',
  '.php', '.php3', '.php4', '.php5', '.phtml',
  '.jsp', '.asp', '.aspx', '.cgi', '.pl', '.py',
  '.js', '.mjs', '.vbs', '.wsf', '.shtml',
  '.htaccess', '.htpasswd',
])

/** Magic bytes 签名映射（文件头字节 → MIME） */
const MAGIC_BYTES: Array<{ mime: string; bytes: number[] }> = [
  { mime: 'image/jpeg', bytes: [0xFF, 0xD8, 0xFF] },
  { mime: 'image/png', bytes: [0x89, 0x50, 0x4E, 0x47] },
  { mime: 'image/gif', bytes: [0x47, 0x49, 0x46, 0x38] },
  { mime: 'image/webp', bytes: [0x52, 0x49, 0x46, 0x46] }, // RIFF (WebP container)
  { mime: 'application/pdf', bytes: [0x25, 0x50, 0x44, 0x46] }, // %PDF
  { mime: 'video/mp4', bytes: [0x00, 0x00, 0x00] }, // ftyp at offset 4
]

/** 最大文件大小（字节），默认 20MB */
const MAX_FILE_SIZE = () => {
  const envMb = Number(process.env.UPLOAD_MAX_SIZE) || 20
  return envMb * 1024 * 1024
}

/**
 * 验证文件安全性
 */
function validateUpload(file: File, buffer: Buffer): { ext: string; safeName: string } {
  // 1. 大小校验
  if (buffer.length > MAX_FILE_SIZE()) {
    throw AppError.badRequest(`文件大小超过限制（最大 ${process.env.UPLOAD_MAX_SIZE || 20}MB）`)
  }

  // 2. 扩展名校验
  const originalExt = path.extname(file.name).toLowerCase()

  // 2a. 黑名单检查
  if (BLOCKED_EXTENSIONS.has(originalExt)) {
    throw AppError.badRequest('不支持的文件类型')
  }

  // 2b. 白名单检查（MIME → 允许的扩展名）
  const allowedExts = ALLOWED_TYPES[file.type]
  if (!allowedExts) {
    throw AppError.badRequest(`不支持的文件类型: ${file.type}`)
  }
  if (!allowedExts.includes(originalExt)) {
    throw AppError.badRequest(`扩展名 ${originalExt} 与文件类型 ${file.type} 不匹配`)
  }

  // 3. Magic bytes 校验（SVG 跳过，因为是文本格式）
  if (file.type !== 'image/svg+xml') {
    const magicEntry = MAGIC_BYTES.find(m => m.mime === file.type)
    if (magicEntry) {
      const fileHeader = Array.from(buffer.subarray(0, 8))
      const matches = magicEntry.bytes.every((b, i) => fileHeader[i] === b)
      if (!matches) {
        throw AppError.badRequest('文件内容与声明类型不一致，可能为伪造文件')
      }
    }
  }

  // 4. SVG 内容安全检查（防止 XSS）
  if (file.type === 'image/svg+xml') {
    const svgContent = buffer.toString('utf-8')
    // 检测危险内容
    const dangerousPatterns = [
      /<script[\s>]/i,
      /on\w+\s*=/i,           // onclick=, onload= 等事件处理器
      /javascript\s*:/i,
      /data\s*:\s*text\/html/i,
      /<foreignObject[\s>]/i,
      /<embed[\s>]/i,
      /<object[\s>]/i,
    ]
    if (dangerousPatterns.some(p => p.test(svgContent))) {
      throw AppError.badRequest('SVG 文件包含不安全内容')
    }
  }

  // 5. 生成安全文件名
  const safeName = `${nanoid(16)}${originalExt}`

  return { ext: originalExt, safeName }
}

// ==================== 路由 ====================

import path from 'node:path'
import fs from 'node:fs/promises'
import { nanoid } from 'nanoid'

const UPLOAD_DIR = () => process.env.UPLOAD_DIR || './uploads'

/**
 * 安全路径拼接 — 防路径穿越
 * 确保解析后的路径始终在上传目录内
 */
function safePath(filename: string): string {
  const uploadDir = path.resolve(UPLOAD_DIR())
  const resolved = path.resolve(uploadDir, filename)
  if (!resolved.startsWith(uploadDir + path.sep) && resolved !== uploadDir) {
    throw AppError.badRequest('非法文件路径')
  }
  return resolved
}

export const mediaRoutes = new Hono()
  .get('/', authGuard, async (c) => {
    const page = Number(c.req.query('page') ?? 1)
    const pageSize = Math.min(Number(c.req.query('pageSize') ?? 20), 100)
    const type = c.req.query('type') // image, video, doc

    const where: Record<string, unknown> = {}
    if (type) {
      where.mimeType = type === 'image' ? { startsWith: 'image/' } : { not: { startsWith: 'image/' } }
    }

    const [items, total] = await Promise.all([
      prisma.media.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.media.count({ where }),
    ])

    return c.json({
      code: 200,
      data: {
        items,
        pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
      },
    })
  })

  .post('/upload', authGuard, async (c) => {
    const user = c.get('user')
    const body = await c.req.parseBody()
    const file = body['file'] as File

    if (!file) throw AppError.badRequest('请选择文件')

    const buffer = Buffer.from(await file.arrayBuffer())

    // 安全校验
    const { safeName } = validateUpload(file, buffer)

    // 保存文件（支持本地/S3/OSS）
    const storage = getStorageDriver()
    const safeFilename = generateSafeFilename(safeName)
    const fileUrl = await storage.upload(safeFilename, buffer, file.type)

    // 获取图片尺寸（仅限图片类型）
    let width: number | null = null
    let height: number | null = null
    if (file.type.startsWith('image/') && file.type !== 'image/svg+xml') {
      try {
        const sharp = (await import('sharp')).default
        const meta = await sharp(buffer).metadata()
        width = meta.width ?? null
        height = meta.height ?? null
      } catch { /* 忽略 */ }
    }

    const media = await prisma.media.create({
      data: {
        filename: safeFilename,
        originalName: file.name,
        mimeType: file.type,
        size: buffer.length,
        url: fileUrl,
        width,
        height,
        uploaderId: user.id,
      },
    })

    return c.json({ code: 201, message: '上传成功', data: media }, 201)
  })

  .delete('/:id', authGuard, requirePermission('media:delete'), async (c) => {
    const id = c.req.param('id')
    const media = await prisma.media.findUnique({ where: { id } })
    if (!media) throw AppError.notFound('文件不存在')

    // 删除文件（支持本地/S3/OSS）
    const storage = getStorageDriver()
    await storage.delete(media.url).catch((err) => {
      logger.warn(`[Media] 文件删除失败: ${media.url}`, err)
    })

    await prisma.media.delete({ where: { id } })
    return c.json({ code: 200, message: '删除成功' })
  })

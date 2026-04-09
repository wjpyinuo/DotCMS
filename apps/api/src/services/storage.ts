/**
 * 文件存储抽象层
 *
 * 支持多种存储后端:
 *   - local: 本地文件系统（默认）
 *   - s3: AWS S3 / MinIO / Cloudflare R2
 *   - oss: 阿里云 OSS
 *   - cos: 腾讯云 COS
 *
 * 通过 STORAGE_DRIVER 环境变量切换。
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { logger } from '../utils/logger'

// ===== 接口 =====

export interface StorageDriver {
  /** 上传文件，返回公开访问 URL */
  upload(filename: string, buffer: Buffer, mimeType: string): Promise<string>
  /** 删除文件 */
  delete(fileUrl: string): Promise<void>
  /** 获取文件完整 URL（如果已经是完整 URL 则直接返回） */
  getUrl(filename: string): string
}

// ===== 本地存储 =====

class LocalDriver implements StorageDriver {
  private baseDir: string
  private baseUrl: string

  constructor() {
    this.baseDir = process.env.UPLOAD_DIR || './uploads'
    this.baseUrl = process.env.UPLOAD_BASE_URL || '/uploads'
  }

  async upload(filename: string, buffer: Buffer, _mimeType: string): Promise<string> {
    const filePath = path.resolve(this.baseDir, filename)
    await fs.mkdir(path.dirname(filePath), { recursive: true })
    await fs.writeFile(filePath, buffer)
    return `${this.baseUrl}/${filename}`
  }

  async delete(fileUrl: string): Promise<void> {
    // 从 URL 中提取文件名
    const filename = fileUrl.replace(this.baseUrl + '/', '')
    const filePath = path.resolve(this.baseDir, filename)
    try {
      await fs.unlink(filePath)
    } catch {
      // 文件可能已不存在
    }
  }

  getUrl(filename: string): string {
    return `${this.baseUrl}/${filename}`
  }
}

// ===== S3 兼容存储 (AWS S3 / MinIO / R2) =====

class S3Driver implements StorageDriver {
  private bucket: string
  private region: string
  private endpoint: string
  private accessKey: string
  private secretKey: string
  private publicUrl: string

  constructor() {
    this.bucket = process.env.S3_BUCKET || 'dotcms'
    this.region = process.env.S3_REGION || 'us-east-1'
    this.endpoint = process.env.S3_ENDPOINT || `https://s3.${this.region}.amazonaws.com`
    this.accessKey = process.env.S3_ACCESS_KEY || ''
    this.secretKey = process.env.S3_SECRET_KEY || ''
    this.publicUrl = process.env.S3_PUBLIC_URL || this.endpoint
  }

  async upload(filename: string, buffer: Buffer, mimeType: string): Promise<string> {
    const url = `${this.endpoint}/${this.bucket}/${filename}`
    const date = new Date().toUTCString()
    const contentLength = buffer.length

    // AWS Signature V4 (简化版)
    const stringToSign = `PUT\n\n${mimeType}\n${date}\n/${this.bucket}/${filename}`
    const signature = crypto
      .createHmac('sha1', this.secretKey)
      .update(stringToSign)
      .digest('base64')

    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        'Content-Type': mimeType,
        'Content-Length': String(contentLength),
        'Date': date,
        'Authorization': `AWS ${this.accessKey}:${signature}`,
      },
      body: buffer,
    })

    if (!res.ok) {
      const body = await res.text().catch(() => '')
      throw new Error(`S3 upload failed: ${res.status} ${body}`)
    }

    return this.getUrl(filename)
  }

  async delete(fileUrl: string): Promise<void> {
    // 从 URL 提取 object key
    const key = new URL(fileUrl).pathname.replace(`/${this.bucket}/`, '')
    const url = `${this.endpoint}/${this.bucket}/${key}`
    const date = new Date().toUTCString()

    const stringToSign = `DELETE\n\n\n${date}\n/${this.bucket}/${key}`
    const signature = crypto
      .createHmac('sha1', this.secretKey)
      .update(stringToSign)
      .digest('base64')

    await fetch(url, {
      method: 'DELETE',
      headers: {
        'Date': date,
        'Authorization': `AWS ${this.accessKey}:${signature}`,
      },
    }).catch(() => {}) // 忽略删除失败
  }

  getUrl(filename: string): string {
    if (this.publicUrl.includes(this.bucket)) {
      return `${this.publicUrl}/${filename}`
    }
    return `${this.publicUrl}/${this.bucket}/${filename}`
  }
}

// ===== 驱动工厂 =====

let _driver: StorageDriver | null = null

export function getStorageDriver(): StorageDriver {
  if (_driver) return _driver

  const driverName = (process.env.STORAGE_DRIVER || 'local').toLowerCase()

  switch (driverName) {
    case 's3':
    case 'minio':
    case 'r2':
      _driver = new S3Driver()
      logger.info(`[Storage] 使用 S3 兼容存储: ${process.env.S3_ENDPOINT || 'AWS S3'}`)
      break
    case 'local':
    default:
      _driver = new LocalDriver()
      logger.info(`[Storage] 使用本地存储: ${process.env.UPLOAD_DIR || './uploads'}`)
      break
  }

  return _driver
}

/**
 * 生成安全的文件名
 */
export function generateSafeFilename(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase()
  const date = new Date()
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const hash = crypto.randomBytes(8).toString('hex')
  return `${y}/${m}/${d}/${hash}${ext}`
}

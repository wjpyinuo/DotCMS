import path from 'path'
import type { DotPlugin, PluginContext, PluginHealthStatus } from '@dotcms/shared'

const manifest = {
  name: 'content-watermark',
  version: '1.0.0',
  description: '图片上传时自动添加水印',
  engines: { dotcms: '>=4.0.0' },
}

let _ctx: PluginContext | null = null

export default {
  manifest,

  async install(ctx: PluginContext) {
    _ctx = ctx

    ctx.hook('media.upload', 'content-watermark', async (data: any) => {
      const ext = path.extname(data.filename || '').toLowerCase()
      if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) return data

      try {
        const sharp = (await import('sharp')).default
        const fs = await import('fs')

        if (!data.path || !fs.existsSync(data.path)) return data

        const meta = await sharp(data.path).metadata()
        const text = (ctx.config.watermarkText as string) || '© DotCMS'
        const opacity = parseFloat(String(ctx.config.watermarkOpacity ?? '0.3'))
        const fontSize = Math.max(16, (meta.width ?? 800) * 0.03)

        const svg = `<svg width="${meta.width}" height="${meta.height}"><text x="${(meta.width ?? 800) - 20}" y="${(meta.height ?? 600) - 20}" text-anchor="end" fill="rgba(255,255,255,${opacity})" font-size="${fontSize}px">${text}</text></svg>`

        await sharp(data.path)
          .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
          .toFile(data.path + '.wm')

        fs.renameSync(data.path + '.wm', data.path)
        ctx.logger.info(`[Watermark] 已添加: ${data.filename}`)
      } catch (err: any) {
        ctx.logger.warn(`[Watermark] 失败: ${err.message}`)
      }

      return data
    }, 5)

    ctx.logger.info('[ContentWatermark] 已加载')
  },

  async health(): Promise<PluginHealthStatus> {
    try {
      const sharp = (await import('sharp')).default
      return { healthy: true, details: { sharpVersion: sharp.versions?.sharp } }
    } catch {
      return { healthy: false, message: 'sharp 未安装' }
    }
  },
} satisfies DotPlugin

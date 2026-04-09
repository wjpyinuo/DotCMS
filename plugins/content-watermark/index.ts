import path from 'path'

export default {
  async install({ hook, logger }: any) {
    hook('media.upload', 'content-watermark', async (data: any) => {
      const ext = path.extname(data.filename || '').toLowerCase()
      if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) return data
      try {
        const sharp = (await import('sharp')).default
        const fs = await import('fs')
        if (!data.path || !fs.existsSync(data.path)) return data
        const meta = await sharp(data.path).metadata()
        const text = process.env.WATERMARK_TEXT || '© DotCMS'
        const opacity = parseFloat(process.env.WATERMARK_OPACITY || '0.3')
        const svg = `<svg width="${meta.width}" height="${meta.height}"><text x="${(meta.width ?? 800) - 20}" y="${(meta.height ?? 600) - 20}" text-anchor="end" fill="rgba(255,255,255,${opacity})" font-size="${Math.max(16, (meta.width ?? 800) * 0.03)}px">${text}</text></svg>`
        await sharp(data.path).composite([{ input: Buffer.from(svg), top: 0, left: 0 }]).toFile(data.path + '.wm')
        fs.renameSync(data.path + '.wm', data.path)
        logger.info(`[Watermark] 已添加: ${data.filename}`)
      } catch (err: any) { logger.warn(`[Watermark] 失败: ${err.message}`) }
      return data
    }, 5)
    logger.info('[ContentWatermark] 已加载')
  },
}

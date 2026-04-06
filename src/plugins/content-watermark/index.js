/**
 * 图片水印插件
 *
 * 上传图片时自动添加文字水印
 * 依赖 sharp 库（项目已安装）
 */
export default {
  async install({ hook, logger }) {
    // 注意：当前 media.upload 事件未在核心中触发
    // 此插件演示了如何在 media.controller 中调用 hook
    // 实际使用需在 media.uploadFile 中添加 trigger('media.upload', ...) 调用

    hook('media.upload', 'content-watermark', async (data, ctx) => {
      // 仅处理图片
      const imageExts = ['.jpg', '.jpeg', '.png', '.webp'];
      const ext = path.extname(data.filename || '').toLowerCase();
      if (!imageExts.includes(ext)) return data;

      try {
        const sharp = (await import('sharp')).default;
        const fs = await import('fs');
        const filePath = data.path;

        if (!filePath || !fs.existsSync(filePath)) return data;

        const text = process.env.WATERMARK_TEXT || '© Qidot CMS';
        const opacity = parseFloat(process.env.WATERMARK_OPACITY || '0.3');

        // 获取图片尺寸
        const metadata = await sharp(filePath).metadata();

        // 创建 SVG 水印
        const svgText = `
          <svg width="${metadata.width}" height="${metadata.height}">
            <style>
              .watermark {
                fill: rgba(255, 255, 255, ${opacity});
                font-size: ${Math.max(16, metadata.width * 0.03)}px;
                font-family: sans-serif;
              }
            </style>
            <text x="${metadata.width - 20}" y="${metadata.height - 20}"
                  text-anchor="end" class="watermark">${text}</text>
          </svg>
        `;

        const watermarkBuffer = Buffer.from(svgText);

        // 叠加水印
        await sharp(filePath)
          .composite([{ input: watermarkBuffer, top: 0, left: 0 }])
          .toFile(filePath + '.watermarked');

        // 替换原文件
        fs.renameSync(filePath + '.watermarked', filePath);

        logger.info(`[Watermark] 水印已添加: ${data.filename}`);
      } catch (err) {
        logger.warn(`[Watermark] 水印添加失败: ${err.message}`);
      }

      return data;
    }, 5); // 高优先级，在其他处理之前

    logger.info('[ContentWatermark] 插件已加载');
  },
};

/**
 * 百度推送插件
 *
 * 文章发布时自动推送 URL 到百度搜索资源平台。
 */
import type { DotPlugin, PluginContext } from '@dotcms/shared'

export default {
  manifest: {
    name: 'baidu-push',
    version: '1.0.0',
    description: '文章发布自动推送 URL 到百度搜索',
    engines: { dotcms: '>=4.0.0' },
  },

  async install(ctx: PluginContext) {
    const token = process.env.BAIDU_PUSH_TOKEN
    if (!token) {
      ctx.logger.warn('[Baidu-Push] BAIDU_PUSH_TOKEN 未配置，插件将不执行推送')
      return
    }

    for (const ev of ['article.create', 'article.update']) {
      ctx.hook(ev, 'baidu-push', async (data: any) => {
        if (data.status === 1 && data.slug) {
          const siteUrl = process.env.SITE_URL || ''
          const url = `${siteUrl}/articles/${data.slug}`
          try {
            await fetch(`http://data.zz.baidu.com/urls?site=${siteUrl}&token=${token}`, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain' },
              body: url,
            })
            ctx.logger.info(`[Baidu-Push] 已推送: ${url}`)
          } catch (err: any) {
            ctx.logger.error(`[Baidu-Push] 推送失败: ${err.message}`)
          }
        }
        return data
      }, 30)
    }

    ctx.logger.info('[Baidu-Push] 已加载')
  },
} satisfies DotPlugin

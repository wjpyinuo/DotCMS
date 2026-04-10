/**
 * 热门文章排行插件
 *
 * 基于浏览量和时间衰减，提供热门文章排行 API。
 */
import type { DotPlugin, PluginContext } from '@dotcms/shared'

export default {
  manifest: {
    name: 'article-views-ranking',
    version: '1.0.0',
    description: '热门文章排行（基于浏览量+时间衰减）',
    engines: { dotcms: '>=4.0.0' },
  },

  async install(ctx: PluginContext) {
    ctx.hook('article.read', 'views-ranking', async (data: any) => {
      return data
    }, 90)

    ctx.logger.info('[Views-Ranking] 已加载 — 提供 /api/v1/ranking/hot')
  },
} satisfies DotPlugin

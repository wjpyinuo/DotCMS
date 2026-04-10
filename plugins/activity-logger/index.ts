import fs from 'node:fs/promises'
import path from 'node:path'
import type { DotPlugin, PluginContext } from '@dotcms/shared'

const LOG_DIR = path.resolve('./logs')
const LOG_FILE = path.join(LOG_DIR, 'activity.log')

const EVENTS: Record<string, string> = {
  'article.create': '创建文章',
  'article.update': '更新文章',
  'article.delete': '删除文章',
  'user.register': '用户注册',
  'user.login': '用户登录',
  'comment.create': '发表评论',
  'inquiry.create': '提交询价',
}

const manifest = {
  name: 'activity-logger',
  version: '1.1.0',
  description: '记录用户操作日志到文件',
  engines: { dotcms: '>=4.0.0' },
}

export default {
  manifest,

  async install(ctx: PluginContext) {
    // 确保目录存在（异步）
    await fs.mkdir(LOG_DIR, { recursive: true })

    for (const [event, label] of Object.entries(EVENTS)) {
      ctx.hook(event, 'activity-logger', async (data: any) => {
        const line = JSON.stringify({
          time: new Date().toISOString(),
          event,
          label,
          resourceId: data.id || '-',
        }) + '\n'
        // 异步追加，不阻塞事件循环
        await fs.appendFile(LOG_FILE, line).catch((err) => {
          ctx.logger.error(`[ActivityLogger] 写入失败: ${err.message}`)
        })
        return data
      }, 100)
    }

    ctx.logger.info('[ActivityLogger] 已加载，监控: ' + Object.keys(EVENTS).join(', '))
  },
} satisfies DotPlugin

import fs from 'fs'
import path from 'path'

const LOG_FILE = path.resolve('./logs/activity.log')

const EVENTS: Record<string, string> = {
  'article.create': '创建文章', 'article.update': '更新文章', 'article.delete': '删除文章',
  'user.register': '用户注册', 'user.login': '用户登录',
  'comment.create': '发表评论', 'inquiry.create': '提交询价',
}

export default {
  async install({ hook, logger }: any) {
    for (const [event, label] of Object.entries(EVENTS)) {
      hook(event, 'activity-logger', async (data: any, ctx: any) => {
        const dir = path.dirname(LOG_FILE)
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
        fs.appendFileSync(LOG_FILE, JSON.stringify({
          time: new Date().toISOString(), event, label,
          userId: ctx.user?.id || '-', resourceId: data.id || '-',
        }) + '\n')
        return data
      }, 100)
    }
    logger.info('[ActivityLogger] 已加载，监控: ' + Object.keys(EVENTS).join(', '))
  },
}

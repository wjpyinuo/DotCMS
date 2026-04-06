/**
 * 操作日志增强插件
 *
 * 在标准操作日志基础上，记录更多事件到独立日志文件
 * 用于审计和安全分析
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../..');
const LOG_DIR = path.join(ROOT, 'logs');
const LOG_FILE = path.join(LOG_DIR, 'activity.log');

function writeLog(entry) {
  if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });
  const line = JSON.stringify(entry) + '\n';
  fs.appendFileSync(LOG_FILE, line, 'utf-8');
}

const EVENT_LABELS = {
  'article.create': '创建文章',
  'article.update': '更新文章',
  'article.delete': '删除文章',
  'user.register': '用户注册',
  'user.login': '用户登录',
  'comment.create': '发表评论',
  'inquiry.create': '提交询价',
};

export default {
  async install({ hook, logger }) {
    for (const [event, label] of Object.entries(EVENT_LABELS)) {
      hook(event, 'activity-logger', async (data, ctx) => {
        writeLog({
          time: new Date().toISOString(),
          event,
          label,
          userId: ctx.user?.id || data.userId || 'anonymous',
          username: ctx.user?.username || data.username || '-',
          resourceId: data.id || '-',
          resourceTitle: data.title || data.name || data.username || '-',
          ip: ctx.req?.ip || '-',
        });
        return data;
      }, 100); // 最后执行，不阻塞主流程
    }

    logger.info('[ActivityLogger] 插件已加载，监控事件: ' + Object.keys(EVENT_LABELS).join(', '));
  },
};

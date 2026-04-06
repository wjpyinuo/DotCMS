# 插件开发指南

Qidot 支持两种扩展机制：**生命周期钩子 (Hooks)** 和 **Webhook**。

## 插件目录结构

```
src/plugins/
└── my-plugin/
    ├── plugin.json       # 插件清单
    ├── index.js          # 入口文件
    └── (其他文件...)
```

## 插件清单 (plugin.json)

```json
{
  "name": "我的插件",
  "slug": "my-plugin",
  "version": "1.0.0",
  "description": "插件描述",
  "author": "作者名",
  "main": "index.js",
  "hooks": [
    "article.create",
    "article.update"
  ],
  "config": {
    "api_key": {
      "type": "string",
      "label": "API 密钥",
      "default": ""
    }
  }
}
```

## 编写入口文件 (index.js)

```javascript
export default {
  /**
   * 插件安装入口
   * @param {object} context - 系统上下文
   * @param {function} context.hook - 注册钩子
   * @param {function} context.trigger - 触发事件
   * @param {object} context.logger - 日志工具
   * @param {object} context.prisma - Prisma 客户端
   */
  async install({ hook, trigger, logger, prisma }) {
    // 注册钩子：文章创建时执行
    hook('article.create', 'my-plugin', async (data, ctx) => {
      logger.info(`[MyPlugin] 文章创建: ${data.title}`);

      // 可以修改数据
      data.customField = 'plugin-added-value';

      // 返回修改后的数据（或不返回保持原样）
      return data;
    }, 10); // 优先级：数字越小越先执行

    // 注册钩子：文章删除时执行
    hook('article.delete', 'my-plugin', async (data, ctx) => {
      logger.info(`[MyPlugin] 文章删除: ${data.id}`);
      // 清理逻辑...
    });
  },
};
```

## 可用钩子事件

### 文章

| 事件 | 触发时机 | 数据 |
|------|----------|------|
| `article.create` | 文章创建 | `{ title, slug, content, ... }` |
| `article.update` | 文章更新 | `{ id, title, slug, content, ... }` |
| `article.delete` | 文章删除 | `{ id, title }` |
| `article.view` | 文章被查看 | `{ id }` |

### 用户

| 事件 | 触发时机 | 数据 |
|------|----------|------|
| `user.register` | 用户注册 | `{ id, username, email, ... }` |
| `user.login` | 用户登录 | `{ id, ip }` |
| `user.update` | 用户更新 | `{ id, ... }` |

### 评论

| 事件 | 触发时机 | 数据 |
|------|----------|------|
| `comment.create` | 评论创建 | `{ id, content, articleId, userId }` |

### 询价

| 事件 | 触发时机 | 数据 |
|------|----------|------|
| `inquiry.create` | 询价创建 | `{ id, name, phone, content }` |
| `inquiry.reply` | 询价回复 | `{ id, reply }` |

### 会员

| 事件 | 触发时机 | 数据 |
|------|----------|------|
| `member.points_change` | 积分变动 | `{ userId, points, type, reason }` |
| `member.level_up` | 等级提升 | `{ userId, oldLevel, newLevel }` |

### 表单

| 事件 | 触发时机 | 数据 |
|------|----------|------|
| `form.submit` | 表单提交 | `{ formId, slug, data }` |

### 系统

| 事件 | 触发时机 | 数据 |
|------|----------|------|
| `system.install` | 系统安装 | `{ siteName, adminUser }` |

## 钩子优先级

数字越小越先执行，默认 10：

```javascript
// 先执行（安全检查）
hook('article.create', 'security-check', handler, 1);

// 后执行（通知）
hook('article.create', 'notify', handler, 20);
```

## 访问数据库

```javascript
hook('article.create', 'my-plugin', async (data, ctx) => {
  // ctx.prisma 是 Prisma 客户端实例
  const count = await ctx.prisma.article.count();
  ctx.logger.info(`当前文章总数: ${count}`);

  // 记录到自定义表
  await ctx.prisma.operationLog.create({
    data: {
      userId: ctx.user?.id,
      action: 'plugin.track',
      resource: 'article',
      resourceId: data.id,
    },
  });

  return data;
});
```

## Webhook（外部通知）

Webhook 将事件通知发送到外部 URL：

```
POST https://external-service.com/webhook
Content-Type: application/json
X-Webhook-Event: article.create
X-Webhook-Secret: your-secret

{
  "event": "article.create",
  "timestamp": "2026-04-06T10:00:00Z",
  "data": {
    "id": "uuid",
    "title": "文章标题",
    ...
  }
}
```

通过后台 API 管理 Webhook：

```bash
# 创建 Webhook
POST /api/webhooks
{
  "url": "https://external.com/hook",
  "events": "article.create,article.delete",
  "secret": "your-secret"
}

# 测试 Webhook
POST /api/webhooks/:id/test
```

## 完整插件示例

参考 `src/plugins/` 目录下的示例插件：
- `seo-sitemap/` — 文章创建时自动生成 Sitemap
- `welcome-email/` — 用户注册时发送欢迎邮件
- `activity-logger/` — 记录所有管理操作
- `content-watermark/` — 上传图片时自动添加水印

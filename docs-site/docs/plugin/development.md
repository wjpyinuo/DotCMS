# DotCMS 插件开发指南

## 快速开始

在 `plugins/` 目录下创建一个新文件夹，包含 `plugin.json` 和 `index.ts`：

```
plugins/my-plugin/
├── plugin.json   # 元数据
└── index.ts      # 插件逻辑
```

## plugin.json

```json
{
  "name": "我的插件",
  "slug": "my-plugin",
  "version": "1.0.0",
  "main": "index.ts",
  "description": "插件功能描述",
  "hooks": ["article.create", "article.update"],
  "engine": ">=4.0.0"
}
```

| 字段 | 必填 | 说明 |
|------|------|------|
| name | ✅ | 插件名称 |
| slug | ✅ | 唯一标识（小写字母+数字+连字符） |
| version | ✅ | 语义化版本号 |
| main | ❌ | 入口文件，默认 `index.ts` |
| description | ❌ | 描述（500 字以内） |
| hooks | ❌ | 监听的事件列表 |
| engine | ❌ | 最低 DotCMS 版本要求 |

## 编写插件

### 方式一：新式（推荐）— 带沙箱上下文

```typescript
import type { DotPlugin, PluginContext } from '@dotcms/shared'

export default {
  manifest: {
    name: 'my-plugin',
    version: '1.0.0',
    description: '示例插件',
    engines: { dotcms: '>=4.0.0' },
  },

  async install(ctx: PluginContext) {
    // 注册事件钩子
    ctx.hook('article.create', 'my-handler', async (data: any) => {
      ctx.logger.info(`文章创建: ${data.id}`)
      return data // 必须返回 data
    }, 50) // 优先级：数字越小越先执行

    // 读取插件目录下的文件
    const config = ctx.readLocalFile('config.json')
    
    ctx.logger.info('插件已加载')
  },

  async uninstall() {
    // 清理资源
  },

  async healthCheck() {
    return { healthy: true, details: 'OK' }
  },
} satisfies DotPlugin
```

### 方式二：旧式 — 直接导出钩子函数

```typescript
export default {
  hooks: ['article.create'],
  'article.create': async (data: any) => {
    console.log('文章创建:', data.id)
    return data
  },
}
```

## 可用事件

| 事件 | 触发时机 | data 包含 |
|------|---------|-----------|
| `article.create` | 文章创建 | id, title, slug, status |
| `article.update` | 文章更新 | id, title, slug, status |
| `article.delete` | 文章删除（软删除） | id, title |
| `article.read` | 文章被访问 | id, viewCount |
| `request.start` | 请求开始 | ip, path, method |

## 安全约束

插件在沙箱中运行，受到以下限制：

- ❌ 禁止访问 `child_process`、`fs`（除 `readLocalFile`）
- ❌ 禁止路径穿越（`readLocalFile` 校验路径）
- ❌ `install()` 超时 10 秒自动终止
- ✅ 可通过 `ctx.logger` 写日志
- ✅ 可通过 `ctx.readLocalFile()` 读取自身目录文件

## 调试

1. 添加插件后重启 API 服务
2. 查看启动日志确认加载状态
3. 通过后台「插件市场」页面管理

## 发布

1. 完善 `plugin.json` 的 description
2. 编写 `README.md` 说明用法
3. 提交 PR 到 DotCMS 仓库

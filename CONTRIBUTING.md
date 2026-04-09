# 贡献指南

## 开发环境

- Node.js >= 22
- pnpm 9.x
- MySQL 8.4（或 Docker）

## 快速开始

```bash
# 1. 克隆仓库
git clone https://github.com/wjpyinuo/DotCMS.git
cd DotCMS

# 2. 安装依赖
pnpm install

# 3. 配置环境变量
cp .env.example .env
# 编辑 .env 填写数据库连接、JWT_SECRET 等

# 4. 初始化数据库
pnpm db:push

# 5. 启动开发
pnpm dev
```

## 代码规范

- **提交信息**：遵循 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/)
  - `feat: 新功能`
  - `fix: 修复`
  - `docs: 文档`
  - `chore: 工程/配置`
  - `refactor: 重构`
  - `test: 测试`
- **格式化**：prettier（pre-commit hook 自动运行）
- **类型检查**：`pnpm typecheck` 必须通过
- **Lint**：`pnpm lint` 必须通过

## 提交 PR

1. Fork 仓库并创建分支
2. 确保 `pnpm typecheck && pnpm lint && pnpm test` 全部通过
3. 填写 PR 模板中的检查清单
4. 关联相关 Issue

## 项目结构

```
apps/
  api/        # Hono 后端 API (port 3000)
  web/        # Nuxt 4 前台 (port 3001)
  admin/      # Vue 3 后台管理
packages/
  shared/     # 共享类型 + Zod Schema
  db/         # Prisma Schema + Client
plugins/      # 插件系统
```

## License

MIT

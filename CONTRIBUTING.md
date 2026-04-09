# Contributing to DotCMS

感谢你对 DotCMS 的贡献兴趣！

## 开发环境

```bash
# 1. 克隆仓库
git clone <repo-url> && cd DotCMS

# 2. 安装依赖
pnpm install

# 3. 配置环境变量
cp .env.example .env
# 编辑 .env 填入数据库等配置

# 4. 初始化数据库
pnpm db:push

# 5. 启动开发
pnpm dev
```

## 项目结构

```
apps/
  api/      # Hono API 后端 (port 3000)
  web/      # Nuxt 4 前台 SSR (port 3001)
  admin/    # Vue 3 后台 SPA (port 5173)
packages/
  db/       # Prisma Schema + Client
  shared/   # 共享类型 + Zod Schema
plugins/    # 插件系统
```

## 代码规范

- **TypeScript 严格模式**：避免 `any`，优先使用精确类型
- **Conventional Commits**：`feat:`, `fix:`, `test:`, `docs:`, `chore:` 等前缀
- **Lint**：提交前运行 `pnpm lint` 和 `pnpm typecheck`
- **测试**：新功能必须附带测试，运行 `pnpm test`

## 提交规范

```
<type>(<scope>): <description>

[可选正文]

[可选脚注]
```

示例：
- `feat(api): add article soft delete`
- `fix(security): validate CSRF token timing-safe`
- `test(auth): add JWT token generation tests`

## Pull Request 流程

1. Fork → 创建功能分支 → 提交更改
2. 确保 `pnpm typecheck && pnpm lint && pnpm test` 全部通过
3. 创建 PR，描述变更内容和原因
4. 等待 CI 通过 + Code Review

## 安全

发现安全漏洞请**不要**公开 Issue，直接联系维护者。


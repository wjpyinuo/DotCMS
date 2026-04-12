# 安装

## 环境要求

- Node.js >= 20
- pnpm >= 9
- MySQL 8.4+
- Redis 7+

## 快速开始

```bash
# 克隆仓库
git clone https://github.com/wjpyinuo/DotCMS.git
cd DotCMS

# 一键初始化（生成密钥 + .env + TLS 证书）
sh setup.sh

# 或手动配置
cp .env.example .env
# 编辑 .env 填入密钥...

# 安装依赖
pnpm install

# 初始化数据库
pnpm db:push

# 启动开发
pnpm dev
```

## Docker 部署

```bash
sh setup.sh
docker compose up -d
```

服务启动后：

| 服务 | 地址 |
|------|------|
| API 后端 | `http://localhost:3000` |
| Nuxt 前台 | `http://localhost:3001` |
| Vue 后台 | `http://localhost:5173` |

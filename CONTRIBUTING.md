# 贡献指南

感谢你对 Qidot WebBuilder CMS 的关注！我们欢迎任何形式的贡献。

## 如何贡献

### 报告问题

1. 在 [Issues](../../issues) 中搜索是否已有相同问题
2. 如果没有，创建新 Issue，包含：
   - 清晰的标题和描述
   - 复现步骤
   - 期望行为 vs 实际行为
   - 环境信息（Node.js 版本、OS、数据库版本）

### 提交代码

1. **Fork** 本仓库
2. 创建功能分支：`git checkout -b feature/your-feature`
3. 编写代码并确保测试通过
4. 提交更改：`git commit -m "feat: 添加某某功能"`
5. 推送分支：`git push origin feature/your-feature`
6. 创建 **Pull Request**

### 分支命名规范

| 前缀 | 用途 | 示例 |
|------|------|------|
| `feature/` | 新功能 | `feature/oauth-wechat` |
| `fix/` | Bug 修复 | `fix/login-429` |
| `docs/` | 文档更新 | `docs/api-reference` |
| `refactor/` | 重构 | `refactor/auth-middleware` |
| `test/` | 测试 | `test/plugin-system` |
| `chore/` | 构建/工具 | `chore/update-deps` |

### Commit 规范

遵循 [Conventional Commits](https://www.conventionalcommits.org/)：

```
<type>(<scope>): <description>

[optional body]

[optional footer]
```

类型：
- `feat`: 新功能
- `fix`: Bug 修复
- `docs`: 文档
- `style`: 格式（不影响代码运行）
- `refactor`: 重构
- `test`: 测试
- `chore`: 构建/工具变更
- `perf`: 性能优化
- `security`: 安全修复

示例：
```
feat(auth): 添加微信 OAuth 登录
fix(media): 修复图片上传大小限制未生效
docs(api): 补充会员中心 API 文档
security(csp): 修复 CSP 配置允许 unsafe-inline
```

## 开发环境

```bash
# 克隆你的 fork
git clone https://github.com/your-username/Qidot_Private_qiyejianzhanquanzhan.git
cd Qidot_Private_qiyejianzhanquanzhan

# 安装依赖
npm install

# 配置环境
cp .env.example .env
# 编辑 .env 配置数据库

# 初始化数据库
npm run db:generate
npm run db:push

# 启动开发服务器
npm run dev

# 运行测试
npm test
```

## 代码规范

- 使用 ES Modules (`import/export`)
- 函数和类添加 JSDoc 注释
- 控制器保持薄层，业务逻辑放在 Service 层
- 所有用户输入必须校验
- 禁止在代码中硬编码密钥
- 新功能必须附带测试

## PR 要求

- [ ] 代码通过现有测试：`npm test`
- [ ] 无 lint 错误
- [ ] 新功能附带测试
- [ ] 更新相关文档
- [ ] Commit 信息符合规范
- [ ] PR 描述清晰说明变更内容和原因

## 安全问题

如果发现安全漏洞，请**不要**在公开 Issue 中报告。请发送邮件至安全团队邮箱。

## 行为准则

请阅读 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。

## 许可证

贡献的代码将在 MIT 许可证下发布。

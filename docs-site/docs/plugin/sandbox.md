# 插件沙箱安全说明

## 架构

DotCMS 使用 `node:vm` 模块运行插件代码。每个插件在独立的 VM Context 中执行，与主进程隔离。

## 当前安全措施

| 层 | 措施 | 说明 |
|---|------|------|
| 模块隔离 | 白名单策略 | 仅暴露 path/crypto/url/util/events/buffer/querystring |
| 网络阻断 | 不暴露 http/https/net/dgram/tls/dns | 插件无法发起网络请求 |
| 文件系统阻断 | 不暴露 fs/child_process/os | 插件无法读写文件或执行命令 |
| 超时控制 | 默认 5s，最大 30s | 防止插件阻塞主进程 |
| 内存监控 | 128MB 阈值 | 超限时记录审计日志 |
| 原型冻结 | 冻结 Object/Function/Array/String.prototype | 防止 constructor.constructor 逃逸 |
| 审计日志 | 记录所有执行事件 | success/error/timeout/memory_exceeded/blocked_module |

## 已知限制

`node:vm` **不是安全边界**（Node.js 官方文档明确说明）。

以下攻击可能突破当前沙箱：
- 原型链深层逃逸（已部分防御）
- V8 引擎漏洞利用
- 定时器洪水攻击（已限制 setTimeout 最大 30s）
- 内存泄漏（已监控但非实时）

## 升级路径

如果插件来源不可信（第三方/社区插件），建议：

1. **Worker Threads 隔离**：插件在独立线程运行，崩溃不影响主进程
2. **进程隔离**：插件在独立 Node.js 进程中运行，通过 IPC 通信
3. **WASM 沙箱**：使用 WASI 运行编译为 WASM 的插件（最强隔离）

## 最佳实践

- 仅安装来自可信来源的插件
- 定期审查插件审计日志（`GET /api/sandbox/audit`）
- 生产环境设置 `maxHeapSize` 和 `timeout` 保守值
- 使用 `plugin.json` 的 `permissions` 字段声明插件所需权限

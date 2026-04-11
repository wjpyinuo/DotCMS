# API 版本迁移指南

## 版本状态

| 版本 | 状态 | 废弃日期 | 停止服务日期 | 替代版本 |
|------|------|---------|-------------|---------|
| v1   | ✅ Active | — | — | — |

## 版本策略

DotCMS API 遵循以下版本管理策略：

### 版本格式
- URL 路径：`/api/v1/...`
- Accept 头：`application/vnd.dotcms.v1+json`
- 两者均可，URL 路径优先级更高

### 生命周期

```
Active → Deprecated → Sunset
         (≥90天)      (停止服务)
```

1. **Active**：正常服务，推荐使用
2. **Deprecated**：仍可用，但响应头包含：
   - `Sunset: <date>` — 停止服务日期
   - `Deprecation: true` — 标记为废弃
   - `Link: </api/v2/>; rel="successor-version"` — 替代版本
3. **Sunset**：返回 `410 Gone` + 迁移指引

### 迁移最佳实践

1. **监控响应头**：检查 `Deprecation` 和 `Sunset` 头
2. **及时迁移**：在 Sunset 日期前完成迁移
3. **使用 Accept 头**：显式指定版本，避免自动升级风险
4. **关注 /api/versions**：获取所有版本状态

### 版本端点

```bash
# 查看所有版本状态
GET /api/versions

# 响应示例
{
  "code": 200,
  "data": {
    "current": "v1",
    "supported": ["v1"],
    "versions": [
      {
        "version": "v1",
        "status": "active"
      }
    ]
  }
}
```

## v1 API 变更记录

### 响应格式
所有接口统一响应格式：
```json
{
  "code": 200,
  "message": "success",
  "data": { ... }
}
```

### 分页格式
```json
{
  "items": [...],
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "total": 100,
    "totalPages": 5
  }
}
```

### 错误格式
```json
{
  "code": 400,
  "message": "参数错误",
  "errors": [
    { "field": "title", "message": "标题不能为空" }
  ]
}
```

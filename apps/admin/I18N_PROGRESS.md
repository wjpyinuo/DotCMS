# Admin i18n 进度日志 / Progress Log

## 状态: ✅ 全量文本替换完成

**开始时间**: 2026-04-10 04:02
**完成时间**: 2026-04-10 04:13

---

## 完成清单

| # | Commit | 文件 | 状态 |
|---|--------|------|------|
| 1 | `a8173c7` | vue-i18n 基础设施 (`i18n/index.ts`, `locales/zh-CN.ts`, `locales/en-US.ts`, `main.ts`) | ✅ |
| 2 | `d61a89e` | `Login.vue` + `Dashboard.vue` | ✅ |
| 3 | `7e110e6` | `Forbidden.vue` + `MainLayout.vue` + `router/permissions.ts` | ✅ |
| 4 | `0bad610` | `ArticleList.vue` + `ArticleEdit.vue` | ✅ |
| 5 | `8c73248` | `CategoryList.vue` + `PageList.vue` + `MediaList.vue` | ✅ |
| 6 | `7588d7f` | `MemberList.vue` + `LogList.vue` + `NavigationList.vue` + `RoleList.vue` + `Settings.vue` | ✅ |

## 技术方案

- **vue-i18n** (`legacy: false` Composition API 模式)
- **两个 locale**: `zh-CN` (简体中文) / `en-US` (English)
- **持久化**: `localStorage.getItem('locale')` — 用户切换语言后自动记住
- **菜单 label**: `MENU_CONFIG` 改为 i18n key (`menu.xxx`)，模板内 `t(menu.label)` 渲染
- **动态列 columns**: 全部改为 `computed(() => [...])` 支持语言切换响应
- **语言切换入口**: 由 `setLocale('en-US')` / `setLocale('zh-CN')` 驱动（需 UI 入口）

## 遗留项 (可选优化)

- [ ] 在 Settings 页面增加语言切换 UI（调用 `setLocale()`）
- [ ] Ant Design Vue locale 联动切换（当前固定 `zhCN`）
- [ ] 检查 TiptapEditor 组件内是否有未国际化的文本
- [ ] 多语言测试（切换后所有页面文案正确显示）

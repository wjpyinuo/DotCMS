/**
 * DotCMS v4 — 共享包入口
 *
 * 子路径导出（按需导入，减少 bundle 体积）：
 *   @dotcms/shared          → 全部类型 + DTO
 *   @dotcms/shared/types    → 仅类型定义（零运行时）
 *   @dotcms/shared/schemas  → Zod 校验 schema
 *   @dotcms/shared/plugin-types → 插件系统类型
 */
export * from './types'
export * from './id'
export * from './id-compat'

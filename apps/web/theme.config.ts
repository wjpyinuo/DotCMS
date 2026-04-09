/**
 * 主题配置
 *
 * 修改 active 字段切换主题。可选值: 'default' | 'minimal' | 自定义主题名
 *
 * 主题目录结构 (Nuxt Layer):
 *   themes/<name>/
 *   ├── nuxt.config.ts    # 主题专属配置（可选）
 *   ├── layouts/          # 布局覆盖
 *   ├── components/       # 组件覆盖
 *   ├── assets/css/       # 样式文件
 *   └── app/              # 页面覆盖（可选）
 */
export default {
  /** 当前激活的主题 */
  active: process.env.NUXT_THEME || 'default',
}

/**
 * 后台菜单配置 + 权限过滤
 */

export interface MenuItem {
  key: string
  label: string
  path?: string
  icon?: string
  permissions?: string[]
  children?: MenuItem[]
}

/**
 * 菜单配置
 *
 * icon 使用 @ant-design/icons-vue 组件名，由 MainLayout 动态解析。
 * label 为 i18n key，由 t() 翻译。
 * permissions 为权限标识数组，空数组表示无需特殊权限。
 */
export const MENU_CONFIG: MenuItem[] = [
  {
    key: 'dashboard',
    label: 'menu.dashboard',
    path: '/',
    icon: 'DashboardOutlined',
    permissions: [],
  },
  {
    key: 'content',
    label: 'menu.content',
    icon: 'FileTextOutlined',
    permissions: ['article:*', 'page:*', 'category:*', 'media:*'],
    children: [
      { key: 'articles', label: 'menu.articles', path: '/articles', permissions: ['article:*'] },
      { key: 'categories', label: 'menu.categories', path: '/categories', permissions: ['category:*'] },
      { key: 'pages', label: 'menu.pages', path: '/pages', permissions: ['page:*'] },
      { key: 'media', label: 'menu.media', path: '/media', permissions: ['media:*'] },
      { key: 'content-models', label: 'menu.content_models', path: '/content-models', permissions: ['config:*'] },
    ],
  },
  {
    key: 'member',
    label: 'menu.members',
    icon: 'UserOutlined',
    path: '/members',
    permissions: ['member:*'],
  },
  {
    key: 'system',
    label: 'menu.system',
    icon: 'SettingOutlined',
    permissions: ['config:*'],
    children: [
      { key: 'navigations', label: 'menu.navigations', path: '/navigations', permissions: ['config:*'] },
      { key: 'roles', label: 'menu.roles', path: '/roles', permissions: ['config:*'] },
      { key: 'logs', label: 'menu.logs', path: '/logs', permissions: ['config:*'] },
      { key: 'audit', label: 'menu.audit', path: '/audit', permissions: ['config:*'] },
      { key: 'seo', label: 'menu.seo', path: '/seo', permissions: ['config:*'] },
      { key: 'reports', label: 'menu.reports', path: '/reports', permissions: ['config:*'] },
      { key: 'users', label: 'menu.users', path: '/users', permissions: ['config:*'] },
      { key: 'cs', label: 'menu.customerService', path: '/customer-service', permissions: ['config:*', 'member:*'] },
      { key: 'plugins', label: 'menu.plugins', path: '/plugins', permissions: ['config:*'] },
      { key: 'settings', label: 'menu.settings', path: '/settings', permissions: ['config:*'] },
    ],
  },
]

/**
 * 根据用户权限过滤菜单
 * 超级管理员（含 * 权限）可看到所有菜单
 */
export function filterMenus(menus: MenuItem[], userPermissions: string[]): MenuItem[] {
  const isSuper = userPermissions.includes('*')

  return menus
    .filter((menu) => {
      // 无权限要求 → 始终显示
      if (!menu.permissions || menu.permissions.length === 0) return true
      // 超级管理员 → 全部显示
      if (isSuper) return true
      // 检查是否有任一匹配权限
      return menu.permissions.some((p) => userPermissions.includes(p))
    })
    .map((menu) => ({
      ...menu,
      children: menu.children ? filterMenus(menu.children, userPermissions) : undefined,
    }))
    .filter((menu) => {
      // 过滤掉有 children 但所有子菜单都被过滤掉的父菜单
      if (menu.children && menu.children.length === 0) return false
      return true
    })
}

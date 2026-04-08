/**
 * 路由权限配置
 *
 * 每个路由可配置 meta.permissions 数组，
 * 用户角色权限满足其中任一即可访问。
 * 超级管理员（权限含 '*'）可访问所有页面。
 */

// 菜单 + 路由权限映射
export interface MenuConfig {
  key: string
  label: string
  icon?: string
  path?: string
  permissions?: string[]
  children?: MenuConfig[]
}

export const MENU_CONFIG: MenuConfig[] = [
  {
    key: 'dashboard',
    label: '仪表盘',
    icon: 'DashboardOutlined',
    path: '/',
    permissions: [], // 所有已登录用户可访问
  },
  {
    key: 'content',
    label: '内容管理',
    icon: 'FileTextOutlined',
    permissions: ['article:*', 'page:*'],
    children: [
      { key: 'articles', label: '文章管理', path: '/articles', permissions: ['article:*'] },
      { key: 'categories', label: '分类管理', path: '/categories', permissions: ['category:*'] },
      { key: 'pages', label: '页面管理', path: '/pages', permissions: ['page:*'] },
      { key: 'media', label: '媒体库', path: '/media', permissions: ['media:*'] },
    ],
  },
  {
    key: 'member',
    label: '会员管理',
    icon: 'UserOutlined',
    path: '/members',
    permissions: ['member:*'],
  },
  {
    key: 'system',
    label: '系统管理',
    icon: 'SettingOutlined',
    permissions: ['config:*'],
    children: [
      { key: 'navigations', label: '导航管理', path: '/navigations', permissions: ['config:*'] },
      { key: 'roles', label: '角色管理', path: '/roles', permissions: ['config:*'] },
      { key: 'logs', label: '操作日志', path: '/logs', permissions: ['config:*'] },
      { key: 'settings', label: '系统设置', path: '/settings', permissions: ['config:*'] },
    ],
  },
]

/**
 * 检查用户是否有权访问指定权限列表中的任一项
 */
export function hasPermission(userPermissions: string[], requiredPermissions?: string[]): boolean {
  if (!requiredPermissions || requiredPermissions.length === 0) return true
  if (userPermissions.includes('*')) return true // 超级管理员
  return requiredPermissions.some(p => userPermissions.includes(p))
}

/**
 * 根据用户权限过滤菜单
 */
export function filterMenus(menus: MenuConfig[], userPermissions: string[]): MenuConfig[] {
  return menus
    .filter(menu => hasPermission(userPermissions, menu.permissions))
    .map(menu => ({
      ...menu,
      children: menu.children ? filterMenus(menu.children, userPermissions) : undefined,
    }))
    .filter(menu => !menu.children || menu.children.length > 0)
}

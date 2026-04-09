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
 * permissions 为权限标识数组，空数组表示无需特殊权限。
 */
export const MENU_CONFIG: MenuItem[] = [
  {
    key: 'dashboard',
    label: '仪表盘',
    path: '/',
    icon: 'DashboardOutlined',
    permissions: [],
  },
  {
    key: 'content',
    label: '内容管理',
    icon: 'FileTextOutlined',
    permissions: ['article:*', 'page:*', 'category:*', 'media:*'],
    children: [
      { key: 'articles', label: '文章管理', path: '/articles', permissions: ['article:*'] },
      { key: 'categories', label: '分类管理', path: '/categories', permissions: ['category:*'] },
      { key: 'pages', label: '页面管理', path: '/pages', permissions: ['page:*'] },
      { key: 'media', label: '媒体管理', path: '/media', permissions: ['media:*'] },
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

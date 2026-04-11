import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

// ---- Vue Router: 类型安全的路由元信息 ----
declare module 'vue-router' {
  interface RouteMeta {
    public?: boolean
    permissions?: string[]
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/Login.vue'),
    meta: { public: true },
  },
  {
    path: '/',
    component: () => import('@/layouts/MainLayout.vue'),
    children: [
      { path: '', name: 'Dashboard', component: () => import('@/views/Dashboard.vue'), meta: { permissions: [] } },
      // 内容管理
      { path: 'articles', name: 'Articles', component: () => import('@/views/content/ArticleList.vue'), meta: { permissions: ['article:*'] } },
      { path: 'articles/create', name: 'ArticleCreate', component: () => import('@/views/content/ArticleEdit.vue'), meta: { permissions: ['article:*'] } },
      { path: 'articles/:id', name: 'ArticleEdit', component: () => import('@/views/content/ArticleEdit.vue'), meta: { permissions: ['article:*'] } },
      { path: 'categories', name: 'Categories', component: () => import('@/views/content/CategoryList.vue'), meta: { permissions: ['category:*'] } },
      { path: 'pages', name: 'Pages', component: () => import('@/views/content/PageList.vue'), meta: { permissions: ['page:*'] } },
      { path: 'media', name: 'Media', component: () => import('@/views/content/MediaList.vue'), meta: { permissions: ['media:*'] } },
      { path: 'content-models', name: 'ContentModels', component: () => import('@/views/content/ContentModelList.vue'), meta: { permissions: ['config:*'] } },
      // 会员
      { path: 'members', name: 'Members', component: () => import('@/views/member/MemberList.vue'), meta: { permissions: ['member:*'] } },
      // 系统
      { path: 'navigations', name: 'Navigations', component: () => import('@/views/system/NavigationList.vue'), meta: { permissions: ['config:*'] } },
      { path: 'roles', name: 'Roles', component: () => import('@/views/system/RoleList.vue'), meta: { permissions: ['config:*'] } },
      { path: 'logs', name: 'Logs', component: () => import('@/views/system/LogList.vue'), meta: { permissions: ['config:*'] } },
      { path: 'audit', name: 'AuditLog', component: () => import('@/views/system/AuditLog.vue'), meta: { permissions: ['config:*'] } },
      { path: 'seo', name: 'SeoManagement', component: () => import('@/views/system/SeoManagement.vue'), meta: { permissions: ['config:*'] } },
      { path: 'reports', name: 'Reports', component: () => import('@/views/system/Reports.vue'), meta: { permissions: ['config:*'] } },
      { path: 'users', name: 'UserList', component: () => import('@/views/system/UserList.vue'), meta: { permissions: ['config:*'] } },
      { path: 'customer-service', name: 'CustomerService', component: () => import('@/views/system/CustomerService.vue'), meta: { permissions: ['config:*', 'member:*'] } },
      { path: 'settings', name: 'Settings', component: () => import('@/views/system/Settings.vue'), meta: { permissions: ['config:*'] } },
      { path: 'plugins', name: 'PluginMarket', component: () => import('@/views/system/PluginMarket.vue'), meta: { permissions: ['config:*'] } },
    ],
  },
  // 403
  {
    path: '/403',
    name: 'Forbidden',
    component: () => import('@/views/Forbidden.vue'),
    meta: { public: true },
  },
  // 捕获所有未知路由
  {
    path: '/:pathMatch(.*)*',
    redirect: '/403',
  },
]

const router = createRouter({
  history: createWebHistory('/admin/'),
  routes,
})

// ---- 导航守卫：使用 Pinia Store 做服务端校验 ----
// 不依赖 localStorage 判断权限（可被客户端篡改）

let authInitialized = false

router.beforeEach(async (to) => {
  // 公开页面 → 直接放行
  if (to.meta.public) return

  // 动态导入 store（避免循环依赖）
  const { useAuthStore } = await import('@/stores/auth')
  const auth = useAuthStore()

  // 首次访问：尝试从 cookie 恢复会话（调用 /api/auth/me）
  if (!authInitialized) {
    authInitialized = true
    await auth.fetchUser()
  }

  // 未登录 → 跳转登录
  if (!auth.isLoggedIn) return '/login'

  // 无权限要求 → 放行
  const requiredPerms = to.meta.permissions
  if (!requiredPerms || requiredPerms.length === 0) return

  // 超级管理员 → 全部放行
  if (auth.isSuperAdmin) return

  // 检查是否有任一匹配权限（来自服务端，非 localStorage）
  const hasAccess = requiredPerms.some((p: string) => auth.hasPermission(p))
  if (!hasAccess) return '/403'
})

export default router

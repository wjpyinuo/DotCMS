import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'

// ---- Vue Router 5: 类型安全的路由元信息 ----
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
      // 会员
      { path: 'members', name: 'Members', component: () => import('@/views/member/MemberList.vue'), meta: { permissions: ['member:*'] } },
      // 系统
      { path: 'navigations', name: 'Navigations', component: () => import('@/views/system/NavigationList.vue'), meta: { permissions: ['config:*'] } },
      { path: 'roles', name: 'Roles', component: () => import('@/views/system/RoleList.vue'), meta: { permissions: ['config:*'] } },
      { path: 'logs', name: 'Logs', component: () => import('@/views/system/LogList.vue'), meta: { permissions: ['config:*'] } },
      { path: 'settings', name: 'Settings', component: () => import('@/views/system/Settings.vue'), meta: { permissions: ['config:*'] } },
    ],
  },
  // 403
  {
    path: '/403',
    name: 'Forbidden',
    component: () => import('@/views/Forbidden.vue'),
    meta: { public: true },
  },
  // Vue Router 5: 捕获所有未知路由
  {
    path: '/:pathMatch(.*)*',
    redirect: '/403',
  },
]

const router = createRouter({
  history: createWebHistory('/admin/'),
  routes,
})

// ---- Vue Router 5: 导航守卫（类型安全） ----
router.beforeEach((to) => {
  // 公开页面 → 直接放行
  if (to.meta.public) return

  // 检查登录
  const token = localStorage.getItem('token')
  if (!token) return '/login'

  // 检查权限
  const permissions = to.meta.permissions
  if (!permissions || permissions.length === 0) return // 无权限要求 → 放行

  // 从 localStorage 获取用户权限（登录时保存）
  const userPerms = JSON.parse(localStorage.getItem('permissions') || '[]')
  if (userPerms.includes('*')) return // 超级管理员

  const hasAccess = permissions.some((p: string) => userPerms.includes(p))
  if (!hasAccess) return '/403'
})

export default router

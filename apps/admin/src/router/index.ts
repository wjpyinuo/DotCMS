import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory('/admin/'),
  routes: [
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
        { path: '', name: 'Dashboard', component: () => import('@/views/Dashboard.vue') },
        { path: 'articles', name: 'Articles', component: () => import('@/views/content/ArticleList.vue') },
        { path: 'articles/create', name: 'ArticleCreate', component: () => import('@/views/content/ArticleEdit.vue') },
        { path: 'articles/:id', name: 'ArticleEdit', component: () => import('@/views/content/ArticleEdit.vue') },
        { path: 'categories', name: 'Categories', component: () => import('@/views/content/CategoryList.vue') },
        { path: 'pages', name: 'Pages', component: () => import('@/views/content/PageList.vue') },
        { path: 'media', name: 'Media', component: () => import('@/views/content/MediaList.vue') },
        { path: 'members', name: 'Members', component: () => import('@/views/member/MemberList.vue') },
        { path: 'settings', name: 'Settings', component: () => import('@/views/system/Settings.vue') },
      ],
    },
  ],
})

router.beforeEach((to) => {
  const token = localStorage.getItem('token')
  if (!to.meta.public && !token) return '/login'
})

export default router

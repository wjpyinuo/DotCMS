import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  { path: '/login', name: 'Login', component: () => import('../views/Login.vue'), meta: { guest: true } },
  {
    path: '/',
    component: () => import('../views/Layout.vue'),
    children: [
      { path: '', name: 'Dashboard', component: () => import('../views/dashboard/index.vue') },
      { path: 'articles', name: 'Articles', component: () => import('../views/article/index.vue') },
      { path: 'articles/create', name: 'ArticleCreate', component: () => import('../views/article/edit.vue') },
      { path: 'articles/:id/edit', name: 'ArticleEdit', component: () => import('../views/article/edit.vue') },
      { path: 'pages', name: 'Pages', component: () => import('../views/page/index.vue') },
      { path: 'categories', name: 'Categories', component: () => import('../views/category/index.vue') },
      { path: 'tags', name: 'Tags', component: () => import('../views/tag/index.vue') },
      { path: 'products', name: 'Products', component: () => import('../views/product/index.vue') },
      { path: 'media', name: 'Media', component: () => import('../views/media/index.vue') },
      { path: 'members', name: 'Members', component: () => import('../views/member/index.vue') },
      { path: 'comments', name: 'Comments', component: () => import('../views/comment/index.vue') },
      { path: 'inquiries', name: 'Inquiries', component: () => import('../views/inquiry/index.vue') },
      { path: 'forms', name: 'Forms', component: () => import('../views/form/index.vue') },
      { path: 'customer-service', name: 'CustomerService', component: () => import('../views/customer-service/index.vue') },
      { path: 'lottery', name: 'Lottery', component: () => import('../views/lottery/index.vue') },
      { path: 'lottery/create', name: 'LotteryCreate', component: () => import('../views/lottery/edit.vue') },
      { path: 'lottery/:id/edit', name: 'LotteryEdit', component: () => import('../views/lottery/edit.vue') },
      { path: 'navigations', name: 'Navigations', component: () => import('../views/navigation/index.vue') },
      { path: 'links', name: 'Links', component: () => import('../views/link/index.vue') },
      { path: 'seo/redirects', name: 'Redirects', component: () => import('../views/seo/index.vue') },
      { path: 'plugins', name: 'Plugins', component: () => import('../views/plugin/index.vue') },
      { path: 'logs', name: 'Logs', component: () => import('../views/log/index.vue') },
      { path: 'settings', name: 'Settings', component: () => import('../views/setting/index.vue') },
    ],
  },
]

const router = createRouter({
  history: createWebHistory('/admin/'),
  routes,
})

router.beforeEach((to, from, next) => {
  const token = localStorage.getItem('admin_token')
  if (to.meta.guest) {
    token ? next('/') : next()
  } else {
    token ? next() : next('/login')
  }
})

export default router

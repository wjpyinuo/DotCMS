<template>
  <div class="admin-layout">
    <aside class="admin-sidebar">
      <div class="sidebar-logo">
        <h2>🏗️ 奇点全站</h2>
        <span>WebBuilder CMS</span>
      </div>
      <div class="sidebar-menu">
        <el-menu :default-active="route.path" router background-color="transparent" text-color="rgba(255,255,255,.7)" active-text-color="#fff">
          <el-menu-item index="/"><el-icon><Monitor /></el-icon><span>仪表盘</span></el-menu-item>
          <el-sub-menu index="content">
            <template #title><el-icon><Document /></el-icon><span>内容管理</span></template>
            <el-menu-item index="/articles">文章管理</el-menu-item>
            <el-menu-item index="/pages">页面管理</el-menu-item>
            <el-menu-item index="/categories">分类管理</el-menu-item>
            <el-menu-item index="/tags">标签管理</el-menu-item>
          </el-sub-menu>
          <el-menu-item index="/products"><el-icon><Goods /></el-icon><span>产品管理</span></el-menu-item>
          <el-menu-item index="/media"><el-icon><Picture /></el-icon><span>媒体管理</span></el-menu-item>
          <el-menu-item index="/members"><el-icon><User /></el-icon><span>会员管理</span></el-menu-item>
          <el-sub-menu index="interaction">
            <template #title><el-icon><ChatDotRound /></el-icon><span>互动管理</span></template>
            <el-menu-item index="/comments">评论管理</el-menu-item>
            <el-menu-item index="/inquiries">询价管理</el-menu-item>
            <el-menu-item index="/forms">表单管理</el-menu-item>
            <el-menu-item index="/customer-service">在线客服</el-menu-item>
          </el-sub-menu>
          <el-sub-menu index="marketing">
            <template #title><el-icon><Present /></el-icon><span>营销活动</span></template>
            <el-menu-item index="/lottery">抽奖管理</el-menu-item>
          </el-sub-menu>
          <el-sub-menu index="site">
            <template #title><el-icon><Setting /></el-icon><span>站点设置</span></template>
            <el-menu-item index="/navigations">导航菜单</el-menu-item>
            <el-menu-item index="/links">友情链接</el-menu-item>
          </el-sub-menu>
          <el-sub-menu index="advanced">
            <template #title><el-icon><Tools /></el-icon><span>高级</span></template>
            <el-menu-item index="/seo/redirects">SEO 重定向</el-menu-item>
            <el-menu-item index="/plugins">插件管理</el-menu-item>
            <el-menu-item index="/logs">操作日志</el-menu-item>
          </el-sub-menu>
          <el-menu-item index="/settings"><el-icon><Setting /></el-icon><span>系统设置</span></el-menu-item>
        </el-menu>
      </div>
    </aside>
    <div class="admin-main">
      <header class="admin-header">
        <div class="breadcrumb">{{ route.meta?.title || currentTitle }}</div>
        <div class="user-info">
          <span class="name">{{ userStore.user?.nickname || userStore.user?.username }}</span>
          <el-dropdown @command="handleCommand">
            <el-avatar :size="32" style="cursor:pointer">{{ (userStore.user?.nickname || 'U')[0] }}</el-avatar>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="logout">退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </header>
      <div class="admin-content">
        <router-view />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useUserStore } from '../stores/user'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const titleMap = { '/': '仪表盘', '/articles': '文章管理', '/pages': '页面管理', '/categories': '分类管理', '/tags': '标签管理', '/media': '媒体管理', '/members': '会员管理', '/forms': '表单管理', '/navigations': '导航菜单', '/links': '友情链接', '/seo/redirects': 'SEO 重定向', '/plugins': '插件管理', '/settings': '系统设置' }
const currentTitle = computed(() => {
  for (const [path, title] of Object.entries(titleMap)) {
    if (route.path.startsWith(path)) return title
  }
  return '后台管理'
})

function handleCommand(cmd) {
  if (cmd === 'logout') {
    userStore.logout()
    router.push('/login')
  }
}
</script>

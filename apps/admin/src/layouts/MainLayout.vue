<template>
  <a-layout class="min-h-screen">
    <a-layout-sider v-model:collapsed="collapsed" :trigger="null" collapsible theme="dark">
      <div class="h-16 flex items-center justify-center text-white text-lg font-bold">
        {{ collapsed ? 'Q' : 'DotCMS' }}
      </div>
      <a-menu v-model:selectedKeys="selectedKeys" theme="dark" mode="inline">
        <a-menu-item key="/" @click="$router.push('/')">
          <template #icon><DashboardOutlined /></template>
          <span>仪表盘</span>
        </a-menu-item>
        <a-sub-menu key="content">
          <template #icon><FileTextOutlined /></template>
          <template #title>内容管理</template>
          <a-menu-item key="/articles" @click="$router.push('/articles')">文章管理</a-menu-item>
          <a-menu-item key="/categories" @click="$router.push('/categories')">分类管理</a-menu-item>
          <a-menu-item key="/pages" @click="$router.push('/pages')">页面管理</a-menu-item>
          <a-menu-item key="/media" @click="$router.push('/media')">媒体库</a-menu-item>
        </a-sub-menu>
        <a-menu-item key="/members" @click="$router.push('/members')">
          <template #icon><UserOutlined /></template>
          <span>会员管理</span>
        </a-menu-item>
        <a-menu-item key="/settings" @click="$router.push('/settings')">
          <template #icon><SettingOutlined /></template>
          <span>系统设置</span>
        </a-menu-item>
      </a-menu>
    </a-layout-sider>

    <a-layout>
      <a-layout-header class="bg-white px-6 flex items-center justify-between shadow-sm">
        <MenuUnfoldOutlined v-if="collapsed" class="text-lg cursor-pointer" @click="collapsed = false" />
        <MenuFoldOutlined v-else class="text-lg cursor-pointer" @click="collapsed = true" />
        <a-dropdown>
          <a-space class="cursor-pointer">
            <a-avatar :src="authStore.user?.avatar" size="small">
              {{ authStore.user?.nickname?.[0] || 'A' }}
            </a-avatar>
            <span>{{ authStore.user?.nickname || '管理员' }}</span>
          </a-space>
          <template #overlay>
            <a-menu>
              <a-menu-item key="logout" @click="handleLogout">退出登录</a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>
      </a-layout-header>

      <a-layout-content class="m-6 p-6 bg-white rounded-lg min-h-[280px]">
        <RouterView />
      </a-layout-content>
    </a-layout>
  </a-layout>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import {
  DashboardOutlined, FileTextOutlined, UserOutlined, SettingOutlined,
  MenuUnfoldOutlined, MenuFoldOutlined,
} from '@ant-design/icons-vue'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const collapsed = ref(false)
const selectedKeys = ref([route.path])

watch(() => route.path, (p) => { selectedKeys.value = [p] })

function handleLogout() {
  authStore.logout()
  router.push('/login')
}
</script>

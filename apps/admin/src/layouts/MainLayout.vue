<template>
  <a-layout class="min-h-screen">
    <a-layout-sider v-model:collapsed="collapsed" :trigger="null" collapsible theme="dark">
      <div class="h-16 flex items-center justify-center text-white text-lg font-bold">
        {{ collapsed ? 'D' : 'DotCMS' }}
      </div>
      <a-menu v-model:selectedKeys="selectedKeys" theme="dark" mode="inline">
        <template v-for="menu in visibleMenus" :key="menu.key">
          <!-- 子菜单 -->
          <a-sub-menu v-if="menu.children" :key="menu.key">
            <template #icon><component :is="iconMap[menu.icon!]" v-if="menu.icon" /></template>
            <template #title>{{ t(menu.label) }}</template>
            <a-menu-item v-for="child in menu.children" :key="child.path!" @click="$router.push(child.path!)">
              {{ t(child.label) }}
            </a-menu-item>
          </a-sub-menu>
          <!-- 普通菜单项 -->
          <a-menu-item v-else :key="menu.path!" @click="$router.push(menu.path!)">
            <template #icon><component :is="iconMap[menu.icon!]" v-if="menu.icon" /></template>
            <span>{{ t(menu.label) }}</span>
          </a-menu-item>
        </template>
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
            <span>{{ authStore.user?.nickname || t('layout.admin') }}</span>
          </a-space>
          <template #overlay>
            <a-menu>
              <a-menu-item key="profile" @click="$router.push('/settings')">{{ t('layout.profile') }}</a-menu-item>
              <a-menu-divider />
              <a-menu-item key="logout" @click="handleLogout">{{ t('layout.logout') }}</a-menu-item>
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
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { MENU_CONFIG, filterMenus } from '@/router/permissions'
import {
  DashboardOutlined,
  FileTextOutlined,
  UserOutlined,
  SettingOutlined,
  MenuUnfoldOutlined,
  MenuFoldOutlined,
} from '@ant-design/icons-vue'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const { t } = useI18n()
const collapsed = ref(false)
const selectedKeys = ref([route.path])

// 图标映射
const iconMap: Record<string, any> = {
  DashboardOutlined,
  FileTextOutlined,
  UserOutlined,
  SettingOutlined,
}

// 根据用户权限过滤菜单
const visibleMenus = computed(() => {
  return filterMenus(MENU_CONFIG, authStore.permissions)
})

watch(
  () => route.path,
  (p) => {
    selectedKeys.value = [p]
  },
)

function handleLogout() {
  authStore.logout()
  router.push('/login')
}
</script>

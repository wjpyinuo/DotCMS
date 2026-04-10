<template>
  <a-config-provider :theme="antdTheme">
    <a-layout class="min-h-screen" :class="{ dark: isDark }">
      <a-layout-sider v-model:collapsed="collapsed" :trigger="null" collapsible :theme="isDark ? 'dark' : 'dark'">
        <div class="h-16 flex items-center justify-center text-white text-lg font-bold">
          {{ collapsed ? 'D' : 'DotCMS' }}
        </div>
        <a-menu v-model:selectedKeys="selectedKeys" theme="dark" mode="inline">
          <template v-for="menu in visibleMenus" :key="menu.key">
            <a-sub-menu v-if="menu.children" :key="menu.key">
              <template #icon><component :is="iconMap[menu.icon!]" v-if="menu.icon" /></template>
              <template #title>{{ t(menu.label) }}</template>
              <a-menu-item v-for="child in menu.children" :key="child.path!" @click="$router.push(child.path!)">
                {{ t(child.label) }}
              </a-menu-item>
            </a-sub-menu>
            <a-menu-item v-else :key="menu.path!" @click="$router.push(menu.path!)">
              <template #icon><component :is="iconMap[menu.icon!]" v-if="menu.icon" /></template>
              <span>{{ t(menu.label) }}</span>
            </a-menu-item>
          </template>
        </a-menu>
      </a-layout-sider>

      <a-layout>
        <a-layout-header :class="isDark ? 'bg-gray-900' : 'bg-white'" class="px-6 flex items-center justify-between shadow-sm">
          <div class="flex items-center gap-3">
            <MenuUnfoldOutlined v-if="collapsed" class="text-lg cursor-pointer" @click="collapsed = false" />
            <MenuFoldOutlined v-else class="text-lg cursor-pointer" @click="collapsed = true" />
          </div>
          <div class="flex items-center gap-4">
            <!-- 暗色模式切换 -->
            <a-tooltip :title="isDark ? '切换亮色模式' : '切换暗色模式'">
              <a-button type="text" @click="toggleDark" class="!text-lg">
                {{ isDark ? '☀️' : '🌙' }}
              </a-button>
            </a-tooltip>
            <!-- 用户下拉 -->
            <a-dropdown>
              <a-space class="cursor-pointer">
                <a-avatar :src="authStore.user?.avatar" size="small">
                  {{ authStore.user?.nickname?.[0] || 'A' }}
                </a-avatar>
                <span :class="isDark ? 'text-gray-300' : ''">{{ authStore.user?.nickname || t('layout.admin') }}</span>
              </a-space>
              <template #overlay>
                <a-menu>
                  <a-menu-item key="profile" @click="$router.push('/settings')">{{ t('layout.profile') }}</a-menu-item>
                  <a-menu-divider />
                  <a-menu-item key="logout" @click="handleLogout">{{ t('layout.logout') }}</a-menu-item>
                </a-menu>
              </template>
            </a-dropdown>
          </div>
        </a-layout-header>

        <a-layout-content class="m-6 p-6 rounded-lg min-h-[280px]" :class="isDark ? 'bg-gray-800 text-gray-100' : 'bg-white'">
          <RouterView />
        </a-layout-content>
      </a-layout>
    </a-layout>
  </a-config-provider>
</template>

<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue'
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
import type { ThemeConfig } from 'ant-design-vue'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const { t } = useI18n()
const collapsed = ref(false)
const selectedKeys = ref([route.path])

// 暗色模式
const isDark = ref(false)

onMounted(() => {
  const saved = localStorage.getItem('dotcms-dark-mode')
  if (saved === 'true') {
    isDark.value = true
  } else if (saved === null && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    isDark.value = true
  }
  applyDarkClass()
})

function toggleDark() {
  isDark.value = !isDark.value
  localStorage.setItem('dotcms-dark-mode', String(isDark.value))
  applyDarkClass()
}

function applyDarkClass() {
  document.documentElement.classList.toggle('dark', isDark.value)
}

// Ant Design 暗色主题
const antdTheme = computed<ThemeConfig>(() => isDark.value ? {
  token: {
    colorBgContainer: '#1f2937',
    colorBgElevated: '#1f2937',
    colorBgLayout: '#111827',
    colorText: '#f3f4f6',
    colorTextSecondary: '#9ca3af',
    colorBorder: '#374151',
    colorBorderSecondary: '#1f2937',
    colorPrimary: '#3b82f6',
  },
} : {})

// 图标映射
const iconMap: Record<string, any> = {
  DashboardOutlined,
  FileTextOutlined,
  UserOutlined,
  SettingOutlined,
}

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

<style>
/* 全局暗色模式 */
.dark body,
.dark .ant-layout,
.dark .ant-layout-content {
  background: #111827;
  color: #f3f4f6;
}
.dark .ant-card,
.dark .ant-table,
.dark .ant-modal-content,
.dark .ant-dropdown-menu,
.dark .ant-popover-inner {
  background: #1f2937;
  color: #f3f4f6;
  border-color: #374151;
}
.dark .ant-input,
.dark .ant-select-selector,
.dark .ant-input-number,
.dark .ant-picker {
  background: #374151;
  color: #f3f4f6;
  border-color: #4b5563;
}
.dark .ant-table-thead > tr > th {
  background: #374151;
  color: #e5e7eb;
}
.dark .ant-table-tbody > tr > td {
  border-color: #374151;
}
.dark .ant-table-tbody > tr:hover > td {
  background: #374151;
}
.dark .ant-tag {
  border-color: transparent;
}
.dark .ant-form-item-label > label {
  color: #d1d5db;
}
.dark .ant-pagination-item,
.dark .ant-pagination-prev,
.dark .ant-pagination-next {
  background: #374151;
  border-color: #4b5563;
}
.dark .ant-pagination-item a {
  color: #d1d5db;
}
.dark .ant-select-dropdown {
  background: #1f2937;
}
.dark .ant-select-item {
  color: #d1d5db;
}
.dark .ant-select-item-option-active {
  background: #374151;
}
</style>

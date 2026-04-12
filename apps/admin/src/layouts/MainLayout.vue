<template>
  <a-config-provider :theme="antdTheme">
    <!-- Skip to content link for keyboard users -->
    <a href="#main-content" class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[9999] focus:bg-blue-600 focus:text-white focus:px-4 focus:py-2 focus:rounded">
      {{ t('layout.skipToContent') }}
    </a>
    <a-layout class="min-h-screen" :class="{ dark: isDark }">
      <!-- 桌面端侧边栏 -->
      <a-layout-sider
        v-if="!isMobile"
        v-model:collapsed="collapsed"
        :trigger="null"
        collapsible
        theme="dark"
        :width="220"
        breakpoint="lg"
        role="navigation"
        :aria-label="t('layout.sidebar')"
      >
        <div class="h-16 flex items-center justify-center text-white text-lg font-bold">
          {{ collapsed ? 'D' : 'DotCMS' }}
        </div>
        <NavMenu :selected-keys="selectedKeys" :menus="visibleMenus" :icon-map="iconMap" @navigate="navigateTo" />
      </a-layout-sider>

      <!-- 移动端抽屉侧边栏 -->
      <a-drawer
        v-if="isMobile"
        v-model:open="drawerOpen"
        placement="left"
        :width="240"
        :closable="false"
        :body-style="{ padding: 0, background: '#001529' }"
      >
        <div class="h-16 flex items-center justify-center text-white text-lg font-bold border-b border-gray-700">
          DotCMS
        </div>
        <NavMenu :selected-keys="selectedKeys" :menus="visibleMenus" :icon-map="iconMap" @navigate="(p: string) => { navigateTo(p); drawerOpen = false }" />
      </a-drawer>

      <a-layout>
        <!-- 顶栏 -->
        <a-layout-header :class="isDark ? 'bg-gray-900' : 'bg-white'" class="px-4 md:px-6 flex items-center justify-between shadow-sm" style="height:64px;line-height:64px">
          <div class="flex items-center gap-3">
            <!-- 移动端汉堡按钮 -->
            <a-button v-if="isMobile" type="text" @click="drawerOpen = true" class="!text-lg" :aria-label="t('layout.openMenu')">
              ☰
            </a-button>
            <!-- 桌面端折叠按钮 -->
            <template v-else>
              <MenuUnfoldOutlined v-if="collapsed" class="text-lg cursor-pointer" @click="collapsed = false" role="button" :aria-label="t('layout.expandSidebar')" tabindex="0" @keydown.enter="collapsed = false" />
              <MenuFoldOutlined v-else class="text-lg cursor-pointer" @click="collapsed = true" role="button" :aria-label="t('layout.collapseSidebar')" tabindex="0" @keydown.enter="collapsed = true" />
            </template>
          </div>
          <div class="flex items-center gap-2 md:gap-4">
            <a-tooltip :title="isDark ? t('layout.toggleLight') : t('layout.toggleDark')">
              <a-button type="text" @click="toggleDark" class="!text-lg" :aria-label="isDark ? t('layout.toggleLight') : t('layout.toggleDark')">
                {{ isDark ? '☀️' : '🌙' }}
              </a-button>
            </a-tooltip>
            <a-dropdown :aria-label="t('layout.userMenu')">
              <a-space class="cursor-pointer">
                <a-avatar :src="authStore.user?.avatar" size="small">
                  {{ authStore.user?.nickname?.[0] || 'A' }}
                </a-avatar>
                <span v-if="!isMobile" :class="isDark ? 'text-gray-300' : ''">{{ authStore.user?.nickname || t('layout.admin') }}</span>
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

        <!-- 内容区 -->
        <a-layout-content id="main-content" class="m-2 md:m-6 p-3 md:p-6 rounded-lg min-h-[280px]" :class="isDark ? 'bg-gray-800 text-gray-100' : 'bg-white'" role="main" :aria-label="t('layout.mainContent')">
          <ErrorBoundary>
            <Suspense v-if="enableSuspense">
              <template #fallback>
                <SkeletonPage />
              </template>
              <RouterView />
            </Suspense>
            <RouterView v-else />
          </ErrorBoundary>
        </a-layout-content>
      </a-layout>
    </a-layout>
  </a-config-provider>
</template>

<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted, Suspense } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { MENU_CONFIG, filterMenus } from '@/router/permissions'
import NavMenu from '@/components/NavMenu.vue'
import ErrorBoundary from '@/components/ErrorBoundary.vue'
import SkeletonPage from '@/components/SkeletonPage.vue'
import {
  DashboardOutlined,
  FileTextOutlined,
  UserOutlined,
  SettingOutlined,
  MenuUnfoldOutlined,
  MenuFoldOutlined,
} from '@ant-design/icons-vue'
import type { ThemeConfig } from 'ant-design-vue/es/theme'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const { t } = useI18n()
const collapsed = ref(false)
const selectedKeys = ref([route.path])
const drawerOpen = ref(false)
const isMobile = ref(false)
const enableSuspense = ref(true)

// 响应式检测
function checkMobile() {
  isMobile.value = window.innerWidth < 768
  if (isMobile.value) collapsed.value = true
}

onMounted(() => {
  checkMobile()
  window.addEventListener('resize', checkMobile)

  const saved = localStorage.getItem('dotcms-dark-mode')
  if (saved === 'true') isDark.value = true
  else if (saved === null && window.matchMedia('(prefers-color-scheme: dark)').matches) isDark.value = true
  applyDarkClass()
})

onUnmounted(() => {
  window.removeEventListener('resize', checkMobile)
})

// 暗色模式
const isDark = ref(false)

function toggleDark() {
  isDark.value = !isDark.value
  localStorage.setItem('dotcms-dark-mode', String(isDark.value))
  applyDarkClass()
}

function applyDarkClass() {
  document.documentElement.classList.toggle('dark', isDark.value)
}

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

const iconMap: Record<string, any> = {
  DashboardOutlined,
  FileTextOutlined,
  UserOutlined,
  SettingOutlined,
}

const visibleMenus = computed(() => filterMenus(MENU_CONFIG, authStore.permissions))

function navigateTo(path: string) {
  router.push(path)
}

watch(() => route.path, (p) => { selectedKeys.value = [p] })

function handleLogout() {
  authStore.logout()
  router.push('/login')
}
</script>

<style>
.dark body, .dark .ant-layout, .dark .ant-layout-content { background:#111827; color:#f3f4f6; }
.dark .ant-card,.dark .ant-table,.dark .ant-modal-content,.dark .ant-dropdown-menu,.dark .ant-popover-inner { background:#1f2937; color:#f3f4f6; border-color:#374151; }
.dark .ant-input,.dark .ant-select-selector,.dark .ant-input-number,.dark .ant-picker { background:#374151; color:#f3f4f6; border-color:#4b5563; }
.dark .ant-table-thead>tr>th { background:#374151; color:#e5e7eb; }
.dark .ant-table-tbody>tr>td { border-color:#374151; }
.dark .ant-table-tbody>tr:hover>td { background:#374151; }
.dark .ant-form-item-label>label { color:#d1d5db; }
.dark .ant-pagination-item,.dark .ant-pagination-prev,.dark .ant-pagination-next { background:#374151; border-color:#4b5563; }
.dark .ant-pagination-item a { color:#d1d5db; }
.dark .ant-select-dropdown { background:#1f2937; }
.dark .ant-select-item { color:#d1d5db; }
.dark .ant-select-item-option-active { background:#374151; }
.dark .ant-drawer-content { background:#001529; }

/* 移动端表格优化 */
@media (max-width: 767px) {
  .ant-table { font-size: 13px; }
  .ant-table-cell { padding: 8px 4px !important; }
}
</style>

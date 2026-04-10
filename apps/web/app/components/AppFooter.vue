<template>
  <footer class="bg-gray-900 text-gray-400 py-12">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div>
          <h3 class="text-white font-semibold mb-4">{{ siteName }}</h3>
          <p class="text-sm">企业级智能建站系统</p>
        </div>
        <div>
          <h4 class="text-white font-semibold mb-4">底部导航</h4>
          <ul class="space-y-2 text-sm">
            <li v-for="item in footerNav" :key="item.url">
              <NuxtLink :to="item.url" class="hover:text-white transition-colors">
                {{ item.label }}
              </NuxtLink>
            </li>
          </ul>
        </div>
        <div>
          <h4 class="text-white font-semibold mb-4">联系我们</h4>
          <p class="text-sm">contact@example.com</p>
        </div>
      </div>
      <div class="border-t border-gray-800 mt-8 pt-8 text-center text-sm">
        &copy; {{ currentYear }} {{ siteName }}. All rights reserved.
      </div>
    </div>
  </footer>
</template>

<script setup lang="ts">
const siteName = ref('DotCMS')
const currentYear = new Date().getFullYear()

const { data: navData } = useApiData('/api/navigations')
const navigations = computed(() => navData.value || [])

const footerNav = computed(() => {
  const nav = navigations.value?.find((n: Record<string, unknown>) => n.location === 'footer')
  return nav ? JSON.parse(nav.items || '[]') : [
    { label: '首页', url: '/' },
    { label: '隐私政策', url: '/pages/privacy' },
    { label: '服务条款', url: '/pages/terms' },
  ]
})
</script>

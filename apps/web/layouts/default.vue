<template>
  <div class="min-h-screen flex flex-col">
    <header class="bg-white shadow-sm sticky top-0 z-50">
      <nav class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <NuxtLink to="/" class="text-xl font-bold text-gray-900">
          {{ siteName }}
        </NuxtLink>
        <div class="hidden md:flex items-center space-x-8">
          <NuxtLink to="/" class="text-gray-600 hover:text-gray-900 transition-colors">首页</NuxtLink>
          <NuxtLink to="/articles" class="text-gray-600 hover:text-gray-900 transition-colors">资讯</NuxtLink>
          <NuxtLink to="/products" class="text-gray-600 hover:text-gray-900 transition-colors">产品</NuxtLink>
          <NuxtLink to="/member" class="text-gray-600 hover:text-gray-900 transition-colors">会员中心</NuxtLink>
        </div>
      </nav>
    </header>

    <main class="flex-1">
      <slot />
    </main>

    <footer class="bg-gray-900 text-gray-400 py-12">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <p>&copy; {{ new Date().getFullYear() }} {{ siteName }}. All rights reserved.</p>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
const siteName = ref('DotCMS')
</script>

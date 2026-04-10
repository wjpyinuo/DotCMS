<template>
  <div class="min-h-screen flex flex-col">
    <header class="sticky top-0 z-50 bg-white shadow-sm">
      <div class="max-w-7xl mx-auto px-6 flex items-center justify-between h-16">
        <NuxtLink to="/" class="flex items-center gap-2 font-bold text-xl no-underline" style="color:var(--theme-primary)">
          <span class="w-9 h-9 rounded-lg flex items-center justify-center text-white text-sm font-bold" style="background:var(--theme-primary)">D</span>
          DotCMS
        </NuxtLink>
        <nav class="hidden md:flex items-center gap-6">
          <NuxtLink to="/" class="text-sm font-medium text-gray-700 hover:text-teal-700">{{ $t('nav.home') }}</NuxtLink>
          <NuxtLink to="/articles" class="text-sm font-medium text-gray-700 hover:text-teal-700">{{ $t('nav.articles') }}</NuxtLink>
          <NuxtLink to="/products" class="text-sm font-medium text-gray-700 hover:text-teal-700">{{ $t('nav.products') }}</NuxtLink>
          <NuxtLink to="/search" class="text-sm font-medium text-gray-700 hover:text-teal-700">🔍</NuxtLink>
        </nav>
        <div class="flex items-center gap-3">
          <select :value="locale" @change="setLocale(($event.target as HTMLSelectElement).value as any)" class="text-sm border border-gray-200 rounded-md px-2 py-1">
            <option v-for="loc in availableLocales" :key="loc.code" :value="loc.code">{{ loc.name }}</option>
          </select>
          <NuxtLink to="/login" class="theme-btn text-sm !py-2 !px-4">{{ $t('nav.login') }}</NuxtLink>
        </div>
      </div>
    </header>
    <main class="flex-1"><slot /></main>
    <footer style="background:var(--theme-text);color:#94a3b8" class="py-12">
      <div class="max-w-7xl mx-auto px-6 grid grid-cols-1 md:grid-cols-3 gap-8">
        <div><div class="text-white font-bold text-lg mb-3">DotCMS</div><p class="text-sm">{{ $t('site.tagline') }}</p></div>
        <div><div class="text-white font-medium mb-3">{{ $t('footer.quick_links') }}</div><div class="space-y-2 text-sm"><NuxtLink to="/articles" class="block text-gray-400 hover:text-white">{{ $t('nav.articles') }}</NuxtLink><NuxtLink to="/products" class="block text-gray-400 hover:text-white">{{ $t('nav.products') }}</NuxtLink></div></div>
        <div><div class="text-white font-medium mb-3">{{ $t('footer.contact') }}</div><p class="text-sm">contact@example.com</p></div>
      </div>
      <div class="mt-8 pt-8 border-t border-gray-700 text-sm text-center max-w-7xl mx-auto px-6">© {{ new Date().getFullYear() }} DotCMS</div>
    </footer>
  </div>
</template>
<script setup lang="ts">
const { locale, locales, setLocale } = useI18n()
const availableLocales = computed(() => (locales.value as Array<{ code: string; name: string }>))
</script>

<template>
  <div class="min-h-screen flex flex-col">
    <header class="border-b border-gray-100">
      <div class="max-w-2xl mx-auto px-6 flex items-center justify-between h-14">
        <NuxtLink to="/" class="font-bold text-lg no-underline text-gray-900" style="font-family:var(--theme-font-heading)">DotCMS</NuxtLink>
        <nav class="flex items-center gap-5">
          <NuxtLink to="/articles" class="text-sm text-gray-500 hover:text-gray-900">{{ $t('nav.articles') }}</NuxtLink>
          <NuxtLink to="/products" class="text-sm text-gray-500 hover:text-gray-900">{{ $t('nav.products') }}</NuxtLink>
          <NuxtLink to="/search" class="text-sm text-gray-500 hover:text-gray-900">🔍</NuxtLink>
          <select :value="locale" @change="setLocale(($event.target as HTMLSelectElement).value as any)" class="text-sm border-0 bg-transparent text-gray-500 cursor-pointer">
            <option v-for="loc in availableLocales" :key="loc.code" :value="loc.code">{{ loc.name }}</option>
          </select>
        </nav>
      </div>
    </header>
    <main class="flex-1"><slot /></main>
    <footer class="border-t border-gray-100 py-8">
      <div class="max-w-2xl mx-auto px-6 text-center text-sm text-gray-400">
        © {{ new Date().getFullYear() }} DotCMS — {{ $t('site.tagline') }}
      </div>
    </footer>
  </div>
</template>
<script setup lang="ts">
const { locale, locales, setLocale } = useI18n()
const availableLocales = computed(() => (locales.value as Array<{ code: string; name: string }>))
</script>

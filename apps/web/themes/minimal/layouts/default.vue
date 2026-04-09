<template>
  <div class="min-h-screen flex flex-col">
    <!-- Header -->
    <header class="border-b border-gray-200">
      <div class="max-w-3xl mx-auto px-6">
        <div class="flex items-center justify-between h-14">
          <NuxtLink to="/" class="font-bold text-lg tracking-tight no-underline text-black">
            DotCMS
          </NuxtLink>
          <nav class="flex items-center gap-5">
            <NuxtLink to="/articles" class="text-sm text-gray-600 hover:text-black">{{ $t('nav.articles') }}</NuxtLink>
            <NuxtLink to="/products" class="text-sm text-gray-600 hover:text-black">{{ $t('nav.products') }}</NuxtLink>
            <NuxtLink to="/search" class="text-sm text-gray-600 hover:text-black">🔍</NuxtLink>
            <select
              :value="locale"
              @change="setLocale(($event.target as HTMLSelectElement).value as any)"
              class="text-sm border-0 bg-transparent text-gray-600 cursor-pointer"
            >
              <option v-for="loc in availableLocales" :key="loc.code" :value="loc.code">{{ loc.name }}</option>
            </select>
          </nav>
        </div>
      </div>
    </header>

    <main class="flex-1">
      <slot />
    </main>

    <footer class="border-t border-gray-200 py-8">
      <div class="max-w-3xl mx-auto px-6 text-center text-sm text-gray-500">
        © {{ new Date().getFullYear() }} DotCMS — {{ $t('site.tagline') }}
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
const { locale, locales, setLocale } = useI18n()
const availableLocales = computed(() =>
  (locales.value as Array<{ code: string; name: string }>)
)
</script>

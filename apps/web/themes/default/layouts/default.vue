<template>
  <div class="min-h-screen flex flex-col">
    <!-- Header -->
    <header class="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-gray-100">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="flex items-center justify-between h-16">
          <!-- Logo -->
          <NuxtLink to="/" class="flex items-center gap-2 font-bold text-xl text-gray-900">
            <span class="w-8 h-8 bg-blue-600 text-white rounded-lg flex items-center justify-center text-sm">D</span>
            DotCMS
          </NuxtLink>

          <!-- Nav -->
          <nav class="hidden md:flex items-center gap-6">
            <NuxtLink to="/" class="text-sm font-medium text-gray-700 hover:text-blue-600">
              {{ $t('nav.home') }}
            </NuxtLink>
            <NuxtLink to="/articles" class="text-sm font-medium text-gray-700 hover:text-blue-600">
              {{ $t('nav.articles') }}
            </NuxtLink>
            <NuxtLink to="/products" class="text-sm font-medium text-gray-700 hover:text-blue-600">
              {{ $t('nav.products') }}
            </NuxtLink>
            <NuxtLink to="/search" class="text-sm font-medium text-gray-700 hover:text-blue-600">
              🔍
            </NuxtLink>
          </nav>

          <!-- Actions -->
          <div class="flex items-center gap-3">
            <select
              :value="locale"
              @change="setLocale(($event.target as HTMLSelectElement).value as any)"
              class="text-sm border border-gray-200 rounded-md px-2 py-1 bg-white"
            >
              <option v-for="loc in availableLocales" :key="loc.code" :value="loc.code">
                {{ loc.name }}
              </option>
            </select>
            <NuxtLink to="/login" class="theme-btn text-sm">
              {{ $t('nav.login') }}
            </NuxtLink>
          </div>
        </div>
      </div>
    </header>

    <!-- Content -->
    <main class="flex-1">
      <slot />
    </main>

    <!-- Footer -->
    <footer class="bg-gray-900 text-gray-400 py-12">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <div class="text-white font-bold text-lg mb-3">DotCMS</div>
            <p class="text-sm">{{ $t('site.tagline') }}</p>
          </div>
          <div>
            <div class="text-white font-medium mb-3">{{ $t('footer.quick_links') }}</div>
            <div class="space-y-2 text-sm">
              <NuxtLink to="/articles" class="block hover:text-white">{{ $t('nav.articles') }}</NuxtLink>
              <NuxtLink to="/products" class="block hover:text-white">{{ $t('nav.products') }}</NuxtLink>
            </div>
          </div>
          <div>
            <div class="text-white font-medium mb-3">{{ $t('footer.contact') }}</div>
            <p class="text-sm">contact@example.com</p>
          </div>
        </div>
        <div class="mt-8 pt-8 border-t border-gray-800 text-sm text-center">
          © {{ new Date().getFullYear() }} DotCMS. Powered by Nuxt 4.
        </div>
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

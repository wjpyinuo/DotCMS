<template>
  <div>
    <!-- Hero -->
    <section class="bg-gradient-to-br from-blue-600 to-indigo-700 text-white py-24">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <h1 class="text-5xl font-bold mb-6">{{ $t('home.hero_title') }}</h1>
        <p class="text-xl text-blue-100 mb-8 max-w-2xl mx-auto">
          {{ $t('home.hero_subtitle') }}
        </p>
        <NuxtLink
          :to="localePath('/articles')"
          class="inline-flex items-center px-8 py-3 bg-white text-blue-600 rounded-lg font-semibold hover:bg-blue-50 transition-colors"
        >
          {{ $t('home.browse_content') }}
          <Icon name="heroicons:arrow-right" class="ml-2 w-5 h-5" />
        </NuxtLink>
      </div>
    </section>

    <!-- 最新文章 -->
    <section class="py-16 bg-gray-50">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 class="text-3xl font-bold text-gray-900 mb-8">{{ $t('home.latest_news') }}</h2>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div
            v-for="article in articles"
            :key="article.id"
            class="bg-white rounded-xl shadow-sm hover:shadow-md transition-shadow overflow-hidden"
          >
            <img
              v-if="article.cover"
              :src="article.cover"
              :alt="article.title"
              class="w-full h-48 object-cover"
            />
            <div class="p-6">
              <h3 class="text-lg font-semibold text-gray-900 mb-2 line-clamp-2">
                {{ article.title }}
              </h3>
              <p class="text-gray-500 text-sm line-clamp-3">{{ article.excerpt }}</p>
              <NuxtLink
                :to="localePath(`/articles/${article.slug}`)"
                class="mt-4 inline-block text-blue-600 hover:text-blue-700 text-sm font-medium"
              >
                {{ $t('home.read_more') }}
              </NuxtLink>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 语言切换 -->
    <div class="fixed bottom-6 right-6 z-50">
      <select
        :value="locale"
        @change="switchLocale(($event.target as HTMLSelectElement).value)"
        class="px-3 py-2 rounded-lg border border-gray-200 bg-white shadow-md text-sm cursor-pointer"
      >
        <option v-for="loc in availableLocales" :key="loc.code" :value="loc.code">
          {{ loc.name }}
        </option>
      </select>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ name: 'home' })

const config = useRuntimeConfig()
const { locale, locales, setLocale } = useI18n()
const localePath = useLocalePath()

const availableLocales = computed(() =>
  (locales.value as Array<{ code: string; name: string }>)
)

function switchLocale(code: string) {
  setLocale(code as string)
}

const { data } = await useFetch<unknown>(`${config.public.apiBase}/api/articles`, {
  query: { pageSize: 6, status: 1 },
})
const articles = computed(() => data.value?.data?.items ?? [])

useSeoMeta({
  title: () => $t('nav.home'),
  description: () => $t('site.tagline'),
})
</script>

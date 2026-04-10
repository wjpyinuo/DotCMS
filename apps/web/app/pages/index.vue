<template>
  <div>
    <HeroSection :title="$t('home.hero_title')" :subtitle="$t('home.hero_subtitle')">
      <template #action>
        <NuxtLink
          :to="localePath('/articles')"
          class="inline-flex items-center px-8 py-3 bg-white text-blue-600 rounded-lg font-semibold hover:bg-blue-50 transition-colors"
        >
          {{ $t('home.browse_content') }}
          <Icon name="heroicons:arrow-right" class="ml-2 w-5 h-5" />
        </NuxtLink>
      </template>
    </HeroSection>

    <section class="py-16 bg-gray-50">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 class="text-3xl font-bold text-gray-900 mb-8">{{ $t('home.latest_news') }}</h2>
        <ContentGrid :cols="3">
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
        </ContentGrid>
      </div>
    </section>

    <LanguageSwitcher />
  </div>
</template>

<script setup lang="ts">
definePageMeta({ name: 'home' })

const config = useRuntimeConfig()
const localePath = useLocalePath()

const { data } = await useFetch<unknown>(`${config.public.apiBase}/api/articles`, {
  query: { pageSize: 6, status: 1 },
})
const articles = computed(() => data.value?.data?.items ?? [])

useSeoMeta({
  title: () => $t('nav.home'),
  description: () => $t('site.tagline'),
})
</script>

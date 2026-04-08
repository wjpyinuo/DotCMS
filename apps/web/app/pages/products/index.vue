<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
    <h1 class="text-3xl font-bold text-gray-900 mb-8">产品中心</h1>
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      <div v-for="product in products" :key="product.id"
        class="bg-white rounded-xl shadow-sm hover:shadow-lg transition-shadow overflow-hidden group">
        <img v-if="product.cover" :src="product.cover" :alt="product.title"
          class="w-full h-56 object-cover group-hover:scale-105 transition-transform duration-300" />
        <div class="p-4">
          <h3 class="font-semibold text-gray-900 line-clamp-1">{{ product.title }}</h3>
          <p class="mt-1 text-sm text-gray-500 line-clamp-2">{{ product.excerpt }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ name: 'products-index' })

const config = useRuntimeConfig()
const { data } = await useFetch<any>(`${config.public.apiBase}/api/articles`, {
  query: { pageSize: 20, status: 1 },
})
const products = computed(() => data.value?.data?.items ?? [])
useSeoMeta({ title: '产品中心' })
</script>

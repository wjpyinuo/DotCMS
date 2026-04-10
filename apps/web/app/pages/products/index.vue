<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
    <PageHeader title="产品中心" />
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      <ProductCard
        v-for="product in products"
        :key="product.id"
        :product="product"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ name: 'products-index' })

const config = useRuntimeConfig()
const { data } = await useFetch<unknown>(`${config.public.apiBase}/api/articles`, {
  query: { pageSize: 20, status: 1 },
})
const products = computed(() => data.value?.data?.items ?? [])
useSeoMeta({ title: '产品中心' })
</script>

<template>
  <div class="bg-white rounded-xl shadow-sm hover:shadow-lg transition-shadow overflow-hidden group">
    <img
      v-if="product.cover"
      :src="product.cover"
      :alt="product.title"
      class="w-full h-56 object-cover group-hover:scale-105 transition-transform duration-300"
    />
    <div class="p-4">
      <h3 class="font-semibold text-gray-900 line-clamp-1">{{ product.title }}</h3>
      <p v-if="product.excerpt" class="mt-1 text-sm text-gray-500 line-clamp-2">
        {{ product.excerpt }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
interface Product {
  id: string
  title: string
  cover?: string
  excerpt?: string
}

defineProps<{
  product: Product
}>()
</script>

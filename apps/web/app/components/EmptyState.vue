<template>
  <div class="text-center py-12 text-gray-500">
    <div v-if="icon" class="text-4xl mb-4">{{ icon }}</div>
    <p class="text-lg">{{ message }}</p>
    <p v-if="description" class="mt-2 text-sm text-gray-400">{{ description }}</p>
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  message: string
  description?: string
  icon?: string
}>(), {
  description: '',
  icon: '',
})
</script>

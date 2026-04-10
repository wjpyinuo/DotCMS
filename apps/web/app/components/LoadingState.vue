<template>
  <div class="text-center py-12">
    <a-spin size="large" />
    <p v-if="text" class="mt-4 text-gray-500">{{ text }}</p>
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  text?: string
}>(), {
  text: '',
})
</script>

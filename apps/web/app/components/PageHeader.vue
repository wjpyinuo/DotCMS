<template>
  <h1 class="text-3xl font-bold text-gray-900 mb-8">
    <slot>{{ title }}</slot>
  </h1>
</template>

<script setup lang="ts">
defineProps<{
  title?: string
}>()
</script>

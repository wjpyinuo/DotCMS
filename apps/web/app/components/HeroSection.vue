<template>
  <section :class="bgClass" class="text-white py-24">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
      <h1 class="text-4xl md:text-5xl font-bold mb-6">{{ title }}</h1>
      <p v-if="subtitle" class="text-xl opacity-90 mb-8 max-w-2xl mx-auto">{{ subtitle }}</p>
      <slot name="action" />
    </div>
  </section>
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{
  title: string
  subtitle?: string
  variant?: 'blue' | 'indigo' | 'gray'
}>(), {
  variant: 'blue',
})

const bgClass = computed(() => ({
  blue: 'bg-gradient-to-br from-blue-600 to-indigo-700',
  indigo: 'bg-gradient-to-br from-indigo-600 to-purple-700',
  gray: 'bg-gray-800',
}[props.variant]))
</script>

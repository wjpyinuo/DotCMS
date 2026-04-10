<template>
  <div :class="gridClass">
    <slot />
  </div>
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{
  cols?: 1 | 2 | 3 | 4
}>(), {
  cols: 3,
})

const gridClass = computed(() => ({
  1: 'grid grid-cols-1 gap-6',
  2: 'grid grid-cols-1 md:grid-cols-2 gap-6',
  3: 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8',
  4: 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6',
}[props.cols]))
</script>

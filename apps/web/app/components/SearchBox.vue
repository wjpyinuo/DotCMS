<template>
  <div class="mb-8">
    <a-input-search
      v-model:value="model"
      :placeholder="placeholder"
      :size="size"
      enter-button="搜索"
      @search="$emit('search', model)"
    />
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  placeholder?: string
  size?: 'large' | 'middle' | 'small'
}>(), {
  placeholder: '搜索文章、产品...',
  size: 'large',
})

defineEmits<{
  search: [value: string]
}>()

const model = defineModel<string>({ default: '' })
</script>

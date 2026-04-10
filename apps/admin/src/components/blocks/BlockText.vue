<template>
  <a-textarea
    :value="data.data.content"
    placeholder="段落内容..."
    :auto-size="{ minRows: 2, maxRows: 10 }"
    @change="(e: any) => emit('update', { content: e.target.value })"
  />
</template>
<script setup lang="ts">
defineProps<{ data: any }>()
const emit = defineEmits<{ (e: 'update', data: any): void }>()
</script>

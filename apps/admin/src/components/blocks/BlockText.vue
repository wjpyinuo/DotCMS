<template>
  <a-textarea
    :value="data.data.content"
    placeholder="段落内容..."
    :auto-size="{ minRows: 2, maxRows: 10 }"
    @change="(e: InputChangeEvent) => emit('update', { content: e.target.value })"
  />
</template>
<script setup lang="ts">
import type { BlockData, TextBlockData, InputChangeEvent } from './types'
defineProps<{ data: BlockData<TextBlockData> }>()
const emit = defineEmits<{ (e: 'update', data: Partial<TextBlockData>): void }>()
</script>

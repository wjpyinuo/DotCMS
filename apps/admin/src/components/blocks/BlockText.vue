<template>
  <a-textarea
    :value="data.data.content"
    :placeholder="t('blocks.textPlaceholder')"
    :auto-size="{ minRows: 2, maxRows: 10 }"
    @change="(e: InputChangeEvent) => emit('update', { content: e.target.value })"
  />
</template>
<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { BlockData, TextBlockData, InputChangeEvent } from './types'
defineProps<{ data: BlockData<TextBlockData> }>()
const emit = defineEmits<{ (e: 'update', data: Partial<TextBlockData>): void }>()
const { t } = useI18n()
</script>

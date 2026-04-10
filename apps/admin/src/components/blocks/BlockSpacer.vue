<template>
  <div>
    <a-slider :value="parseInt(data.data.height || '48')" :min="8" :max="120" :step="8" @change="(v: number) => emit('update', { height: v + 'px' })" />
    <div class="text-xs text-gray-400">{{ t('blocks.spacerHeight', { height: data.data.height || '48px' }) }}</div>
    <div :style="{ height: data.data.height || '48px' }" class="border-l-2 border-dashed border-gray-200 ml-4" />
  </div>
</template>
<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { BlockData, SpacerBlockData, InputChangeEvent } from './types'
defineProps<{ data: BlockData<SpacerBlockData> }>()
const emit = defineEmits<{ (e: 'update', data: Partial<SpacerBlockData>): void }>()
const { t } = useI18n()
</script>

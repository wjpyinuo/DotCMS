<template>
  <div>
    <div class="flex gap-2 mb-2">
      <a-select :value="data.data.level" size="small" style="width:80px" @change="(v: number) => emit('update', { level: v })">
        <a-select-option :value="1">H1</a-select-option>
        <a-select-option :value="2">H2</a-select-option>
        <a-select-option :value="3">H3</a-select-option>
      </a-select>
      <a-select :value="data.data.align" size="small" style="width:80px" @change="(v: string) => emit('update', { align: v })">
        <a-select-option value="left">{{ t('blocks.alignLeft') }}</a-select-option>
        <a-select-option value="center">{{ t('blocks.alignCenter') }}</a-select-option>
        <a-select-option value="right">{{ t('blocks.alignRight') }}</a-select-option>
      </a-select>
    </div>
    <a-input
      :value="data.data.text"
      :placeholder="t('blocks.headingContent')"
      size="large"
      :style="{ textAlign: data.data.align }"
      @change="(e: InputChangeEvent) => emit('update', { text: e.target.value })"
    />
  </div>
</template>
<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { BlockData, HeadingBlockData, InputChangeEvent } from './types'
defineProps<{ data: BlockData<HeadingBlockData> }>()
const emit = defineEmits<{ (e: 'update', data: Partial<HeadingBlockData>): void }>()
const { t } = useI18n()
</script>

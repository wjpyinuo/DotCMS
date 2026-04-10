<template>
  <div>
    <a-select :value="data.data.style" size="small" style="width:120px" @change="(v: string) => emit('update', { style: v })">
      <a-select-option value="solid">{{ t('blocks.dividerSolid') }}</a-select-option>
      <a-select-option value="dashed">{{ t('blocks.dividerDashed') }}</a-select-option>
      <a-select-option value="dotted">{{ t('blocks.dividerDotted') }}</a-select-option>
    </a-select>
    <hr :style="{ borderStyle: data.data.style, borderColor: data.data.color }" class="mt-2" />
  </div>
</template>
<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { BlockData, DividerBlockData, InputChangeEvent } from './types'
defineProps<{ data: BlockData<DividerBlockData> }>()
const emit = defineEmits<{ (e: 'update', data: Partial<DividerBlockData>): void }>()
const { t } = useI18n()
</script>

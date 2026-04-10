<template>
  <div>
    <div class="flex gap-2 mb-2">
      <a-input :value="data.data.src" :placeholder="t('blocks.imageUrl')" @change="(e: InputChangeEvent) => emit('update', { src: e.target.value })" />
      <a-input :value="data.data.alt" :placeholder="t('blocks.imageAlt')" style="width:200px" @change="(e: InputChangeEvent) => emit('update', { alt: e.target.value })" />
    </div>
    <a-input :value="data.data.caption" :placeholder="t('blocks.imageCaption')" size="small" @change="(e: InputChangeEvent) => emit('update', { caption: e.target.value })" />
    <img v-if="data.data.src" :src="data.data.src" :alt="data.data.alt" class="mt-2 max-h-48 rounded border object-cover" />
  </div>
</template>
<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { BlockData, ImageBlockData, InputChangeEvent } from './types'
defineProps<{ data: BlockData<ImageBlockData> }>()
const emit = defineEmits<{ (e: 'update', data: Partial<ImageBlockData>): void }>()
const { t } = useI18n()
</script>

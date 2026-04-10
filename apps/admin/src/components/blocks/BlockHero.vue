<template>
  <div class="p-6 rounded-lg" :style="{ background: data.data.bgColor || '#3b82f6', color: data.data.textColor || '#fff' }">
    <a-input :value="data.data.title" placeholder="主标题" class="mb-2 !bg-transparent !border-white/30 !text-white" @change="(e: InputChangeEvent) => emit('update', { title: e.target.value })" />
    <a-input :value="data.data.subtitle" placeholder="副标题" class="mb-3 !bg-transparent !border-white/30 !text-white/80" @change="(e: InputChangeEvent) => emit('update', { subtitle: e.target.value })" />
    <div class="flex gap-2">
      <a-input :value="data.data.ctaText" placeholder="按钮文字" style="width:140px" size="small" @change="(e: InputChangeEvent) => emit('update', { ctaText: e.target.value })" />
      <a-input :value="data.data.ctaLink" placeholder="按钮链接" size="small" @change="(e: InputChangeEvent) => emit('update', { ctaLink: e.target.value })" />
      <a-input type="color" :value="data.data.bgColor || '#3b82f6'" style="width:40px" @change="(e: InputChangeEvent) => emit('update', { bgColor: e.target.value })" />
    </div>
  </div>
</template>
<script setup lang="ts">
import type { BlockData, HeroBlockData, InputChangeEvent } from './types'
defineProps<{ data: BlockData<HeroBlockData> }>()
const emit = defineEmits<{ (e: 'update', data: Partial<HeroBlockData>): void }>()
</script>

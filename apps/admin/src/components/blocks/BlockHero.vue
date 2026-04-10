<template>
  <div class="absolute inset-0 bg-black/40 flex flex-col items-center justify-center gap-3 p-8 opacity-0 group-hover:opacity-100 transition-opacity">
    <a-input :value="data.data.title" :placeholder="t('blocks.heroTitle')" class="mb-2 !bg-transparent !border-white/30 !text-white" @change="(e: InputChangeEvent) => emit('update', { title: e.target.value })" />
    <a-input :value="data.data.subtitle" :placeholder="t('blocks.heroSubtitle')" class="mb-3 !bg-transparent !border-white/30 !text-white/80" @change="(e: InputChangeEvent) => emit('update', { subtitle: e.target.value })" />
    <div class="flex gap-2 w-full max-w-xs">
      <a-input :value="data.data.ctaText" :placeholder="t('blocks.ctaText')" style="width:140px" size="small" @change="(e: InputChangeEvent) => emit('update', { ctaText: e.target.value })" />
      <a-input :value="data.data.ctaLink" :placeholder="t('blocks.ctaLink')" size="small" @change="(e: InputChangeEvent) => emit('update', { ctaLink: e.target.value })" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

type InputChangeEvent = { target: { value: string } }

interface BlockData {
  type: string
  data: Record<string, unknown>
}

defineProps<{ data: BlockData }>()
const emit = defineEmits<{ 'update': [data: Record<string, unknown>] }>()
const { t } = useI18n()
</script>

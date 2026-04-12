<template>
  <div>
    <a-textarea
      :value="data.data.code"
      :placeholder="t('blocks.htmlPlaceholder')"
      :auto-size="{ minRows: 3, maxRows: 12 }"
      style="font-family: monospace; font-size: 13px"
      @change="(e: InputChangeEvent) => emit('update', { code: e.target.value })"
    />
    <div v-if="data.data.code" class="mt-2 p-3 bg-gray-50 rounded text-xs text-gray-500">
      <div :innerHTML="safeHtml(data.data.code)" />
    </div>
  </div>
</template>
<script setup lang="ts">
import { useSafeHtml } from '@/composables/useSafeHtml'
import { useI18n } from 'vue-i18n'
import type { BlockData, HtmlBlockData, InputChangeEvent } from './types'
defineProps<{ data: BlockData<HtmlBlockData> }>()
const emit = defineEmits<{ (e: 'update', data: Partial<HtmlBlockData>): void }>()
const { t } = useI18n()
const { safeHtml } = useSafeHtml()
</script>

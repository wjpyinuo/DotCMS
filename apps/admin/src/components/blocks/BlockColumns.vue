<template>
  <div>
    <div class="flex gap-2 mb-2">
      <a-select :value="data.data.count" size="small" style="width:100px" @change="onCountChange">
        <a-select-option :value="2">{{ t('blocks.columns2', { n: 2 }) }}</a-select-option>
        <a-select-option :value="3">{{ t('blocks.columns3', { n: 3 }) }}</a-select-option>
        <a-select-option :value="4">{{ t('blocks.columns4', { n: 4 }) }}</a-select-option>
      </a-select>
    </div>
    <div class="grid gap-3" :style="{ gridTemplateColumns: `repeat(${data.data.count || 2}, 1fr)` }">
      <a-textarea
        v-for="(item, i) in data.data.items"
        :key="i"
        :value="item.content"
        :placeholder="t('blocks.columnContent', { n: i + 1 })"
        :auto-size="{ minRows: 2, maxRows: 6 }"
        @change="(e: InputChangeEvent) => updateItem(i, e.target.value)"
      />
    </div>
  </div>
</template>
<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { BlockData, ColumnsBlockData, InputChangeEvent } from './types'
const props = defineProps<{ data: BlockData<ColumnsBlockData> }>()
const emit = defineEmits<{ (e: 'update', data: Partial<ColumnsBlockData>): void }>()
const { t } = useI18n()

function onCountChange(count: number) {
  const items = [...(props.data.data.items || [])]
  while (items.length < count) items.push({ content: '' })
  emit('update', { count, items: items.slice(0, count) })
}

function updateItem(index: number, content: string) {
  const items = [...(props.data.data.items || [])]
  items[index] = { ...items[index], content }
  emit('update', { items })
}
</script>

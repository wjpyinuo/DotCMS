<template>
  <div>
    <a-textarea
      :value="data.data.code"
      placeholder="自定义 HTML 代码"
      :auto-size="{ minRows: 3, maxRows: 12 }"
      style="font-family: monospace; font-size: 13px"
      @change="(e: any) => emit('update', { code: e.target.value })"
    />
    <div v-if="data.data.code" class="mt-2 p-3 bg-gray-50 rounded text-xs text-gray-500">
      <div v-html="data.data.code" />
    </div>
  </div>
</template>
<script setup lang="ts">
defineProps<{ data: any }>()
const emit = defineEmits<{ (e: 'update', data: any): void }>()
</script>

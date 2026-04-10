<template>
  <div>
    <a-select :value="data.data.style" size="small" style="width:120px" @change="(v: string) => emit('update', { style: v })">
      <a-select-option value="solid">实线</a-select-option>
      <a-select-option value="dashed">虚线</a-select-option>
      <a-select-option value="dotted">点线</a-select-option>
    </a-select>
    <hr :style="{ borderStyle: data.data.style, borderColor: data.data.color }" class="mt-2" />
  </div>
</template>
<script setup lang="ts">
defineProps<{ data: any }>()
const emit = defineEmits<{ (e: 'update', data: any): void }>()
</script>

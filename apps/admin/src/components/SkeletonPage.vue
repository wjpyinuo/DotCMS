<template>
  <div class="skeleton-page">
    <!-- 顶部标题骨架 -->
    <div class="mb-6">
      <a-skeleton :paragraph="{ rows: 1 }" active :title="{ width: '30%' }" />
    </div>

    <!-- 筛选/工具栏骨架 -->
    <a-card v-if="showFilters" class="mb-4">
      <a-row :gutter="16">
        <a-col v-for="i in filterCols" :key="i" :span="24 / filterCols">
          <a-skeleton-input active block />
        </a-col>
      </a-row>
    </a-card>

    <!-- 表格骨架 -->
    <a-card>
      <a-skeleton :paragraph="{ rows: tableRows }" active />
    </a-card>

    <!-- 分页骨架 -->
    <div class="mt-4 flex justify-end">
      <a-skeleton-button active :size="24" />
    </div>
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  showFilters?: boolean
  filterCols?: number
  tableRows?: number
}>(), {
  showFilters: true,
  filterCols: 3,
  tableRows: 8,
})
</script>

<template>
  <div class="page-wrapper">
    <!-- 页面头部 -->
    <div v-if="title || $slots.extra" class="flex items-center justify-between mb-6">
      <h2 class="text-2xl font-bold">{{ title }}</h2>
      <slot name="extra" />
    </div>

    <!-- 描述 -->
    <p v-if="description" class="text-gray-500 mb-4">{{ description }}</p>

    <!-- 主内容 -->
    <slot />
  </div>
</template>

<script setup lang="ts">
/**
 * PageWrapper — 页面布局封装
 *
 * 统一 Admin 页面的标题、操作区、内容区布局。
 * 不依赖任何 UI 框架组件，纯 CSS + Vue slot。
 *
 * 使用方式：
 *   <PageWrapper title="文章管理">
 *     <template #extra>
 *       <a-button type="primary">新建</a-button>
 *     </template>
 *     <DataTable ... />
 *   </PageWrapper>
 */
defineProps<{
  title?: string
  description?: string
}>()
</script>

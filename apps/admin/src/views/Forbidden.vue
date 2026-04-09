<template>
  <div class="min-h-screen flex items-center justify-center bg-gray-50">
    <a-result status="403" title="403" sub-title="抱歉，您没有权限访问此页面">
      <template #extra>
        <a-button type="primary" @click="$router.push('/')">返回仪表盘</a-button>
      </template>
    </a-result>
  </div>
</template>

<script setup lang="ts">
// 403 Forbidden — 无权限页面
</script>

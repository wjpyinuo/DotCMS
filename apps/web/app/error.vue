<template>
  <div class="error-page">
    <div class="error-container">
      <h1 class="error-code">{{ error?.statusCode || 500 }}</h1>
      <p class="error-message">{{ errorMessage }}</p>
      <div class="error-actions">
        <button class="btn-retry" @click="handleError">返回首页</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()

const errorMessage = computed(() => {
  if (props.error?.statusCode === 404) return '页面不存在'
  if (props.error?.statusCode === 403) return '没有访问权限'
  return props.error?.message || '服务器出了点问题'
})

function handleError() {
  clearError({ redirect: '/' })
}
</script>

<style scoped>
.error-page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  background: #f8f9fa;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}

.error-container {
  text-align: center;
  padding: 2rem;
}

.error-code {
  font-size: 8rem;
  font-weight: 700;
  color: #e74c3c;
  margin: 0;
  line-height: 1;
}

.error-message {
  font-size: 1.5rem;
  color: #555;
  margin: 1rem 0 2rem;
}

.btn-retry {
  padding: 0.75rem 2rem;
  font-size: 1rem;
  background: #3498db;
  color: #fff;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.2s;
}

.btn-retry:hover {
  background: #2980b9;
}
</style>

<template>
  <slot v-if="!hasError" />
  <div v-else class="error-boundary">
    <a-result status="error" :title="t('errorBoundary.title')">
      <template #subTitle>
        <p class="text-gray-500">{{ errorMessage }}</p>
      </template>
      <template #extra>
        <a-space>
          <a-button type="primary" @click="retry">
            {{ t('errorBoundary.retry') }}
          </a-button>
          <a-button @click="goHome">
            {{ t('errorBoundary.goHome') }}
          </a-button>
        </a-space>
      </template>
      <div v-if="showDetails" class="mt-4">
        <a-collapse size="small">
          <a-collapse-panel key="1" :header="t('errorBoundary.details')">
            <pre class="text-xs text-gray-500 overflow-auto max-h-48">{{ errorStack }}</pre>
          </a-collapse-panel>
        </a-collapse>
      </div>
    </a-result>
  </div>
</template>

<script setup lang="ts">
import { ref, onErrorCaptured } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  /** 是否显示错误详情（开发环境默认开启） */
  showDetails?: boolean
}>()

const { t } = useI18n()
const router = useRouter()

const hasError = ref(false)
const errorMessage = ref('')
const errorStack = ref('')
const key = ref(0)

onErrorCaptured((err: Error) => {
  hasError.value = true
  errorMessage.value = err.message || t('errorBoundary.unknown')
  errorStack.value = err.stack || ''
  // 阻止错误继续向上传播
  return false
})

function retry() {
  hasError.value = false
  errorMessage.value = ''
  errorStack.value = ''
  key.value++
}

function goHome() {
  hasError.value = false
  router.push('/')
}
</script>

<style scoped>
.error-boundary {
  padding: 48px 24px;
  text-align: center;
}
</style>

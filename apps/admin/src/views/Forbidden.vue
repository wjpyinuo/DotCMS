<template>
  <div class="min-h-screen flex items-center justify-center bg-gray-50">
    <a-result status="403" :title="t('forbidden.title')" :sub-title="t('forbidden.subtitle')">
      <template #extra>
        <a-button type="primary" @click="$router.push('/')">{{ t('forbidden.back') }}</a-button>
      </template>
    </a-result>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
const { t } = useI18n()
</script>

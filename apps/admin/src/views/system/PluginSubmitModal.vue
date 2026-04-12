<template>
  <a-modal v-model:open="visible" :title="t('pluginMarket.submitTitle')" width="640px" @ok="handleSubmit" :confirm-loading="submitting">
    <a-form :model="form" layout="vertical">
      <a-form-item :label="t('pluginMarket.slug')" required>
        <a-input v-model:value="form.slug" placeholder="my-plugin" :maxlength="50" />
      </a-form-item>
      <a-form-item :label="t('pluginMarket.pluginName')" required>
        <a-input v-model:value="form.name" :maxlength="100" />
      </a-form-item>
      <a-row :gutter="16">
        <a-col :span="12">
          <a-form-item :label="t('pluginMarket.version')" required>
            <a-input v-model:value="form.version" placeholder="1.0.0" />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item :label="t('pluginMarket.author')" required>
            <a-input v-model:value="form.author" :maxlength="100" />
          </a-form-item>
        </a-col>
      </a-row>
      <a-form-item :label="t('pluginMarket.description')" required>
        <a-textarea v-model:value="form.description" :rows="3" :maxlength="500" show-count />
      </a-form-item>
      <a-row :gutter="16">
        <a-col :span="12">
          <a-form-item :label="t('pluginMarket.homepage')">
            <a-input v-model:value="form.homepage" placeholder="https://..." />
          </a-form-item>
        </a-col>
        <a-col :span="12">
          <a-form-item :label="t('pluginMarket.repoUrl')">
            <a-input v-model:value="form.repoUrl" placeholder="https://github.com/..." />
          </a-form-item>
        </a-col>
      </a-row>
      <a-form-item :label="t('pluginMarket.sourceCode')">
        <a-textarea v-model:value="form.sourceCode" :rows="6" placeholder="export default { install(ctx) { ... } }" />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import api from '@/api'

const { t } = useI18n()

const visible = ref(false)
const submitting = ref(false)
const form = reactive({
  slug: '',
  name: '',
  version: '1.0.0',
  description: '',
  author: '',
  homepage: '',
  repoUrl: '',
  sourceCode: '',
})

function open() {
  Object.assign(form, { slug: '', name: '', version: '1.0.0', description: '', author: '', homepage: '', repoUrl: '', sourceCode: '' })
  visible.value = true
}

async function handleSubmit() {
  if (!form.slug || !form.name || !form.version || !form.description || !form.author) {
    message.warning(t('pluginMarket.fillRequired'))
    return
  }
  submitting.value = true
  try {
    await api.post('/plugin-registry/submit', { ...form })
    message.success(t('pluginMarket.submitSuccess'))
    visible.value = false
  } catch (e: unknown) {
    message.error(((e as Record<string, unknown>)?.response as Record<string, unknown>)?.data?.message as string || (e as Error)?.message || t('pluginMarket.submitFailed'))
  } finally { submitting.value = false }
}

defineExpose({ open })
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h2 class="text-2xl font-bold">{{ t('media.title') }}</h2>
      <a-upload :custom-upload="handleUpload" :show-upload-list="false">
        <a-button type="primary">{{ t('media.upload') }}</a-button>
      </a-upload>
    </div>
    <a-row :gutter="[16, 16]">
      <a-col :span="4" v-for="file in files" :key="file.id">
        <a-card hoverable size="small">
          <template #cover>
            <img v-if="file.mimeType?.startsWith('image/')" :src="file.url" class="h-32 object-cover" />
            <div v-else class="h-32 flex items-center justify-center bg-gray-100 text-gray-400">📄</div>
          </template>
          <a-card-meta :title="file.originalName" :description="formatSize(file.size)" />
        </a-card>
      </a-col>
    </a-row>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import api from '@/api'

const { t } = useI18n()
const files = ref([])

function formatSize(bytes: number) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / 1024 / 1024).toFixed(1) + ' MB'
}

async function handleUpload(options: unknown) {
  const formData = new FormData()
  formData.append('file', options.file)
  await api.post('/media/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
  message.success(t('media.uploadSuccess'))
  fetchFiles()
}

async function fetchFiles() {
  const res = await api.get('/media')
  files.value = res.data?.items || []
}

onMounted(fetchFiles)
</script>

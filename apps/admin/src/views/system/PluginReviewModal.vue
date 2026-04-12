<template>
  <a-modal v-model:open="visible" :title="t('pluginMarket.reviewTitle')" width="900px" :footer="null">
    <a-table
      :columns="columns"
      :data-source="submissions"
      :loading="loading"
      size="small"
      :pagination="{ pageSize: 10 }"
      :scroll="{ x: 'max-content' }"
    >
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'status'">
          <a-tag :color="record.status === 'pending' ? 'orange' : record.status === 'approved' ? 'green' : 'red'">
            {{ t(`pluginMarket.submission_${record.status}`) }}
          </a-tag>
        </template>
        <template v-if="column.key === 'action' && record.status === 'pending'">
          <a-space>
            <a-popconfirm :title="t('pluginMarket.approveConfirm')" @confirm="review(record.id, 'approve')">
              <a-button size="small" type="primary">{{ t('pluginMarket.approve') }}</a-button>
            </a-popconfirm>
            <a-popconfirm :title="t('pluginMarket.rejectConfirm')" @confirm="review(record.id, 'reject')">
              <a-button size="small" danger>{{ t('pluginMarket.reject') }}</a-button>
            </a-popconfirm>
          </a-space>
        </template>
      </template>
    </a-table>
  </a-modal>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import api from '@/api'

const emit = defineEmits<{ refreshed: [] }>()
const { t } = useI18n()

const visible = ref(false)
const loading = ref(false)
const submissions = ref<Record<string, unknown>[]>([])

const columns = computed(() => [
  { title: 'Slug', dataIndex: 'slug', key: 'slug', width: 120 },
  { title: t('pluginMarket.pluginName'), dataIndex: 'name', key: 'name', width: 120 },
  { title: t('pluginMarket.version'), dataIndex: 'version', key: 'version', width: 80 },
  { title: t('pluginMarket.author'), dataIndex: 'author', key: 'author', width: 100 },
  { title: t('pluginMarket.status'), dataIndex: 'status', key: 'status', width: 90 },
  { title: t('common.createdAt'), dataIndex: 'createdAt', key: 'createdAt', width: 160 },
  { title: t('common.action'), key: 'action', width: 160 },
])

async function open() {
  visible.value = true
  loading.value = true
  try {
    const res = await api.get('/plugin-registry/submissions')
    submissions.value = res.data?.items || res.items || []
  } catch { message.error(t('pluginMarket.loadFailed')) }
  finally { loading.value = false }
}

async function review(id: string, action: 'approve' | 'reject') {
  try {
    await api.post('/plugin-registry/review', { id, action })
    message.success(action === 'approve' ? t('pluginMarket.approved') : t('pluginMarket.rejected'))
    await open()
    emit('refreshed')
  } catch { message.error(t('pluginMarket.reviewFailed')) }
}

defineExpose({ open })
</script>

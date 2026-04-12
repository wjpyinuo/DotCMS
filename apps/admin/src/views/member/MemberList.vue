<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">{{ t('member.title') }}</h2>
    <a-table :columns="columns" :data-source="members" :loading="loading" row-key="id" :scroll="{ x: 'max-content' }">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'status'">
          <a-tag :color="record.status === 1 ? 'green' : 'red'">
            {{ record.status === 1 ? t('member.normal') : t('member.disabled') }}
          </a-tag>
        </template>
      </template>
    </a-table>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import api from '@/api'

const { t } = useI18n()
const loading = ref(false)
const members = ref([])
const columns = computed(() => [
  { title: t('member.username'), dataIndex: 'username', key: 'username' },
  { title: t('member.nickname'), dataIndex: 'nickname', key: 'nickname' },
  { title: t('member.email'), dataIndex: 'email', key: 'email' },
  { title: t('common.status'), dataIndex: 'status', key: 'status', width: 100 },
  { title: t('member.registerTime'), dataIndex: 'createdAt', key: 'createdAt', width: 180 },
])

onMounted(async () => {
  loading.value = true
  try {
    const res = await api.get('/auth/me') // placeholder
    // members.value = res.data?.items || []
  } finally {
    loading.value = false
  }
})
</script>

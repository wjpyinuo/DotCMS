<template>
  <PageWrapper :title="t('page.title')">
    <template #extra>
      <a-button type="primary" @click="$router.push('/pages/create')">{{ t('page.create') }}</a-button>
    </template>

    <DataTable :columns="columns" :data="pages" :loading="loading" row-key="id">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'status'">
          <a-tag :color="record.status === 1 ? 'green' : 'orange'">
            {{ record.status === 1 ? t('page.published') : t('page.draft') }}
          </a-tag>
        </template>
        <template v-if="column.key === 'action'">
          <a-space>
            <a>{{ t('page.edit') }}</a>
            <a class="text-red-500">{{ t('page.delete') }}</a>
          </a-space>
        </template>
      </template>
    </DataTable>
  </PageWrapper>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import api from '@/api'
import PageWrapper from '@/components/PageWrapper.vue'
import DataTable from '@/components/DataTable.vue'

const { t } = useI18n()
const loading = ref(false)
const pages = ref([])
const columns = computed(() => [
  { title: t('common.title'), dataIndex: 'title', key: 'title' },
  { title: 'Slug', dataIndex: 'slug', key: 'slug' },
  { title: t('common.status'), dataIndex: 'status', key: 'status', width: 100 },
  { title: t('common.action'), key: 'action', width: 150 },
])

onMounted(async () => {
  loading.value = true
  try {
    const res = await api.get('/pages')
    pages.value = res.data?.items || []
  } finally {
    loading.value = false
  }
})
</script>

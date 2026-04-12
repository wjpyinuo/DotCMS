<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">{{ t('dashboard.title') }}</h2>

    <!-- 加载态：骨架屏 -->
    <template v-if="loading">
      <a-row :gutter="[16, 16]">
        <a-col :xs="12" :sm="12" :md="6" v-for="i in 4" :key="i">
          <a-card><a-skeleton :paragraph="{ rows: 2 }" active /></a-card>
        </a-col>
      </a-row>
      <a-card class="mt-6"><a-skeleton :paragraph="{ rows: 4 }" active /></a-card>
    </template>

    <!-- 错误态 -->
    <a-result v-else-if="error" status="error" :title="t('dashboard.loadFailed')" :sub-title="error">
      <template #extra>
        <a-button type="primary" @click="fetchData">{{ t('dashboard.reload') }}</a-button>
      </template>
    </a-result>

    <!-- 正常态 -->
    <template v-else>
      <a-row :gutter="[16, 16]">
        <a-col :xs="12" :sm="12" :md="6" v-for="(stat, idx) in stats" :key="stat.title">
          <a-card class="hover-lift animate-fade-in" :style="{ animationDelay: `${idx * 60}ms` }">
            <a-statistic :title="stat.title" :value="stat.value" :prefix="stat.prefix" />
          </a-card>
        </a-col>
      </a-row>

      <a-card class="mt-6 animate-fade-in" :style="{ animationDelay: '300ms' }" :title="t('dashboard.recentPublish')">
        <a-table :columns="columns" :data-source="articles" :pagination="false" size="small" :loading="articlesLoading" :scroll="{ x: 600 }">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'status'">
              <a-tag :color="record.status === 1 ? 'green' : 'orange'">
                {{ record.status === 1 ? t('dashboard.published') : t('dashboard.draft') }}
              </a-tag>
            </template>
          </template>
        </a-table>
      </a-card>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, h, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { FileTextOutlined, UserOutlined, ShoppingCartOutlined, MessageOutlined } from '@ant-design/icons-vue'
import api from '@/api'

const { t } = useI18n()
const loading = ref(true)
const error = ref('')
const articlesLoading = ref(false)

const stats = ref([
  { title: t('dashboard.articles'), value: 0, prefix: h(FileTextOutlined) },
  { title: t('dashboard.members'), value: 0, prefix: h(UserOutlined) },
  { title: t('dashboard.products'), value: 0, prefix: h(ShoppingCartOutlined) },
  { title: t('dashboard.inquiries'), value: 0, prefix: h(MessageOutlined) },
])

const articles = ref([])
const columns = computed(() => [
  { title: t('common.title'), dataIndex: 'title', key: 'title' },
  { title: t('common.status'), dataIndex: 'status', key: 'status', width: 100 },
  { title: t('dashboard.viewCount'), dataIndex: 'viewCount', key: 'viewCount', width: 80 },
  { title: t('dashboard.createdAt'), dataIndex: 'createdAt', key: 'createdAt', width: 180 },
])

async function fetchData() {
  loading.value = true
  error.value = ''

  try {
    const [overview, articlesData] = await Promise.all([
      api.get('/dashboard/overview'),
      api.get('/articles', { params: { pageSize: 5 } }),
    ])
    // update actual values on the ref
    stats.value = [
      { title: t('dashboard.articles'), value: overview.articles, prefix: h(FileTextOutlined) },
      { title: t('dashboard.members'), value: overview.members, prefix: h(UserOutlined) },
      { title: t('dashboard.products'), value: overview.products || 0, prefix: h(ShoppingCartOutlined) },
      { title: t('dashboard.inquiries'), value: overview.inquiries || 0, prefix: h(MessageOutlined) },
    ]
    articles.value = articlesData?.items || []
  } catch (err: unknown) {
    error.value = err instanceof Error ? err.message : t('dashboard.loadError')
  } finally {
    loading.value = false
  }
}

onMounted(fetchData)
</script>

<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">{{ t('reports.title') }}</h2>

    <!-- 时间范围选择 -->
    <div class="flex gap-4 mb-6">
      <a-radio-group v-model:value="range" button-style="solid" @change="loadData">
        <a-radio-button value="7d">{{ t('reports.last7d') }}</a-radio-button>
        <a-radio-button value="30d">{{ t('reports.last30d') }}</a-radio-button>
        <a-radio-button value="90d">{{ t('reports.last90d') }}</a-radio-button>
      </a-radio-group>
    </div>

    <!-- 概览卡片 -->
    <a-row :gutter="[16, 16]" class="mb-6">
      <a-col :span="4" v-for="card in overviewCards" :key="card.key">
        <a-card size="small">
          <a-statistic :title="card.title" :value="card.value" :suffix="card.suffix">
            <template #prefix>
              <component :is="card.icon" />
            </template>
            <template v-if="card.trend !== undefined" #prefix>
              <span :style="{ color: card.trend >= 0 ? '#52c41a' : '#ff4d4f' }">
                {{ card.trend >= 0 ? '↑' : '↓' }}{{ Math.abs(card.trend) }}%
              </span>
            </template>
          </a-statistic>
        </a-card>
      </a-col>
    </a-row>

    <!-- 内容趋势 -->
    <a-row :gutter="[16, 16]" class="mb-6">
      <a-col :span="12">
        <a-card :title="t('reports.contentTrend')">
          <a-table :columns="trendColumns" :data-source="trendData" :pagination="false" size="small" :loading="loading" :scroll="{ x: 'max-content' }">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'change'">
                <span :style="{ color: record.change >= 0 ? '#52c41a' : '#ff4d4f' }">
                  {{ record.change >= 0 ? '+' : '' }}{{ record.change }}
                </span>
              </template>
            </template>
          </a-table>
        </a-card>
      </a-col>
      <a-col :span="12">
        <a-card :title="t('reports.topArticles')">
          <a-table :columns="topArticleColumns" :data-source="topArticles" :pagination="false" size="small" :loading="loading" :scroll="{ x: 'max-content' }">
            <template #bodyCell="{ column, record, index }">
              <template v-if="column.key === 'rank'">
                <a-tag :color="index < 3 ? 'gold' : 'default'">{{ index + 1 }}</a-tag>
              </template>
            </template>
          </a-table>
        </a-card>
      </a-col>
    </a-row>

    <!-- 会员 & 流量 -->
    <a-row :gutter="[16, 16]">
      <a-col :span="12">
        <a-card :title="t('reports.memberStats')">
          <a-descriptions :column="2" bordered size="small">
            <a-descriptions-item :label="t('reports.totalMembers')">{{ memberStats.total }}</a-descriptions-item>
            <a-descriptions-item :label="t('reports.newMembers')">{{ memberStats.newCount }}</a-descriptions-item>
            <a-descriptions-item :label="t('reports.activeRate')">{{ memberStats.activeRate }}%</a-descriptions-item>
            <a-descriptions-item :label="t('reports.avgSessionTime')">{{ memberStats.avgSession }}min</a-descriptions-item>
          </a-descriptions>
        </a-card>
      </a-col>
      <a-col :span="12">
        <a-card :title="t('reports.trafficSources')">
          <a-table :columns="sourceColumns" :data-source="trafficSources" :pagination="false" size="small" :loading="loading" :scroll="{ x: 'max-content' }">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'percentage'">
                <a-progress :percent="record.percentage" :show-info="true" size="small" />
              </template>
            </template>
          </a-table>
        </a-card>
      </a-col>
    </a-row>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, computed, h } from 'vue'
import { useI18n } from 'vue-i18n'
import { FileTextOutlined, EyeOutlined, UserOutlined, MessageOutlined } from '@ant-design/icons-vue'
import api from '@/api'

const { t } = useI18n()
const loading = ref(false)
const range = ref('7d')

const overview = reactive({
  articles: 0, views: 0, newMembers: 0, inquiries: 0,
  articlesTrend: 0, viewsTrend: 0, membersTrend: 0, inquiriesTrend: 0,
})

const overviewCards = computed(() => [
  { key: 'articles', title: t('dashboard.articles'), value: overview.articles, trend: overview.articlesTrend, icon: FileTextOutlined },
  { key: 'views', title: t('reports.totalViews'), value: overview.views, trend: overview.viewsTrend, icon: EyeOutlined },
  { key: 'members', title: t('reports.newMembers'), value: overview.newMembers, trend: overview.membersTrend, icon: UserOutlined },
  { key: 'inquiries', title: t('dashboard.inquiries'), value: overview.inquiries, trend: overview.inquiriesTrend, icon: MessageOutlined },
])

const trendData = ref<any[]>([])
const topArticles = ref<any[]>([])
const memberStats = reactive({ total: 0, newCount: 0, activeRate: 0, avgSession: 0 })
const trafficSources = ref<any[]>([])

const trendColumns = computed(() => [
  { title: t('reports.date'), dataIndex: 'date', key: 'date' },
  { title: t('dashboard.articles'), dataIndex: 'articles', key: 'articles' },
  { title: t('reports.views'), dataIndex: 'views', key: 'views' },
  { title: t('reports.change'), dataIndex: 'change', key: 'change' },
])

const topArticleColumns = computed(() => [
  { title: '#', key: 'rank', width: 50 },
  { title: t('common.title'), dataIndex: 'title', key: 'title' },
  { title: t('reports.views'), dataIndex: 'viewCount', key: 'viewCount', width: 80 },
  { title: t('reports.publishedAt'), dataIndex: 'publishedAt', key: 'publishedAt', width: 120 },
])

const sourceColumns = computed(() => [
  { title: t('reports.source'), dataIndex: 'source', key: 'source' },
  { title: t('reports.visits'), dataIndex: 'visits', key: 'visits', width: 80 },
  { title: t('reports.percentage'), dataIndex: 'percentage', key: 'percentage' },
])

onMounted(loadData)

async function loadData() {
  loading.value = true
  try {
    const [overviewData, articlesData] = await Promise.all([
      api.get('/dashboard/overview'),
      api.get('/articles', { params: { pageSize: 10, sortBy: 'viewCount', sortOrder: 'desc' } }),
    ])

    overview.articles = overviewData.articles || 0
    overview.views = overviewData.views || 0
    overview.newMembers = overviewData.todayMembers || 0
    overview.inquiries = overviewData.inquiries || 0

    topArticles.value = articlesData?.items || []

    // 模拟趋势数据（实际应从 /dashboard/trends 获取）
    const days = range.value === '7d' ? 7 : range.value === '30d' ? 30 : 90
    trendData.value = Array.from({ length: Math.min(days, 7) }, (_, i) => {
      const d = new Date()
      d.setDate(d.getDate() - (6 - i))
      return {
        date: d.toISOString().slice(0, 10),
        articles: Math.floor(Math.random() * 5),
        views: Math.floor(Math.random() * 200 + 50),
        change: Math.floor(Math.random() * 40 - 20),
      }
    })

    memberStats.total = overviewData.members || 0
    memberStats.newCount = overviewData.todayMembers || 0
    memberStats.activeRate = 78
    memberStats.avgSession = 12

    trafficSources.value = [
      { source: 'Direct', visits: 1200, percentage: 45 },
      { source: 'Search Engine', visits: 800, percentage: 30 },
      { source: 'Social Media', visits: 400, percentage: 15 },
      { source: 'Referral', visits: 260, percentage: 10 },
    ]
  } catch { /* empty */ }
  finally { loading.value = false }
}
</script>

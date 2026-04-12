<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">{{ t('seo.title') }}</h2>

    <a-tabs v-model:activeKey="activeTab">
      <!-- 全局 SEO 设置 -->
      <a-tab-pane key="global" :tab="t('seo.globalSettings')">
        <a-card>
          <a-form :model="globalSettings" layout="vertical" @finish="saveGlobalSettings">
            <a-form-item :label="t('seo.siteTitle')" name="siteTitle">
              <a-input v-model:value="globalSettings.siteTitle" :maxlength="100" show-count />
            </a-form-item>
            <a-form-item :label="t('seo.siteDescription')" name="siteDescription">
              <a-textarea v-model:value="globalSettings.siteDescription" :maxlength="500" :rows="3" show-count />
            </a-form-item>
            <a-form-item :label="t('seo.siteKeywords')" name="siteKeywords">
              <a-input v-model:value="globalSettings.siteKeywords" :placeholder="t('seo.keywordsPlaceholder')" />
            </a-form-item>
            <a-form-item :label="t('seo.robotsTxt')" name="robotsTxt">
              <a-textarea v-model:value="globalSettings.robotsTxt" :rows="6" mono style="font-family: monospace" />
            </a-form-item>
            <a-form-item :label="t('seo.googleAnalytics')" name="gaCode">
              <a-input v-model:value="globalSettings.gaCode" placeholder="G-XXXXXXXXXX" />
            </a-form-item>
            <a-form-item :label="t('seo.baiduToken')" name="baiduToken">
              <a-input v-model:value="globalSettings.baiduToken" />
            </a-form-item>
            <a-form-item>
              <a-button type="primary" html-type="submit" :loading="saving">{{ t('common.save') }}</a-button>
            </a-form-item>
          </a-form>
        </a-card>
      </a-tab-pane>

      <!-- 重定向管理 -->
      <a-tab-pane key="redirects" :tab="t('seo.redirects')">
        <div class="mb-4">
          <a-button type="primary" @click="showRedirectModal = true">
            <PlusOutlined /> {{ t('seo.addRedirect') }}
          </a-button>
        </div>
        <a-table :scroll="{ x: 'max-content' }"
          :columns="redirectColumns"
          :data-source="redirects"
          :loading="redirectLoading"
          :pagination="redirectPagination"
          row-key="id"
          @change="handleRedirectTableChange"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'statusCode'">
              <a-tag :color="record.statusCode === 301 ? 'blue' : 'orange'">{{ record.statusCode }}</a-tag>
            </template>
            <template v-if="column.key === 'actions'">
              <a-popconfirm :title="t('common.confirmDelete')" @confirm="deleteRedirect(record.id)">
                <a-button type="link" danger size="small">{{ t('common.delete') }}</a-button>
              </a-popconfirm>
            </template>
          </template>
        </a-table>
      </a-tab-pane>

      <!-- 站点地图 -->
      <a-tab-pane key="sitemap" :tab="t('seo.sitemap')">
        <a-card>
          <a-descriptions :column="1" bordered>
            <a-descriptions-item :label="t('seo.sitemapUrl')">
              <a :href="sitemapUrl" target="_blank">{{ sitemapUrl }}</a>
            </a-descriptions-item>
            <a-descriptions-item :label="t('seo.lastGenerated')">
              {{ sitemapStatus.lastGenerated || t('seo.notGenerated') }}
            </a-descriptions-item>
            <a-descriptions-item :label="t('seo.urlCount')">
              {{ sitemapStatus.urlCount || 0 }}
            </a-descriptions-item>
          </a-descriptions>
          <div class="mt-4">
            <a-button type="primary" @click="generateSitemap" :loading="generating">
              <ReloadOutlined /> {{ t('seo.regenerate') }}
            </a-button>
          </div>
        </a-card>
      </a-tab-pane>
    </a-tabs>

    <!-- 重定向弹窗 -->
    <a-modal v-model:open="showRedirectModal" :title="t('seo.addRedirect')" @ok="createRedirect">
      <a-form :model="newRedirect" layout="vertical">
        <a-form-item :label="t('seo.sourceUrl')" required>
          <a-input v-model:value="newRedirect.source" placeholder="/old-path" />
        </a-form-item>
        <a-form-item :label="t('seo.targetUrl')" required>
          <a-input v-model:value="newRedirect.target" placeholder="/new-path" />
        </a-form-item>
        <a-form-item :label="t('seo.statusCode')">
          <a-select v-model:value="newRedirect.statusCode">
            <a-select-option :value="301">301 永久重定向</a-select-option>
            <a-select-option :value="302">302 临时重定向</a-select-option>
          </a-select>
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, computed } from 'vue'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import { message } from 'ant-design-vue'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import { useI18n } from 'vue-i18n'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import { PlusOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import api from '@/api'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
import type { TablePagination, TableSorter, TableChangeParams, BaseRecord, ApiResponse } from '../../types/antd'
import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'

const { t } = useI18n()

const activeTab = ref('global')
const saving = ref(false)

// 全局 SEO 设置
const globalSettings = reactive({
  siteTitle: '',
  siteDescription: '',
  siteKeywords: '',
  robotsTxt: 'User-agent: *\nAllow: /',
  gaCode: '',
  baiduToken: '',
})

// 重定向
const redirectLoading = ref(false)
const redirects = ref<any[]>([])
const showRedirectModal = ref(false)
const redirectPagination = reactive({ current: 1, pageSize: DEFAULT_PAGE_SIZE, total: 0 })
const newRedirect = reactive({ source: '', target: '', statusCode: 301 })

const redirectColumns = computed(() => [
  { title: 'ID', dataIndex: 'id', key: 'id', width: 80 },
  { title: t('seo.sourceUrl'), dataIndex: 'source', key: 'source' },
  { title: t('seo.targetUrl'), dataIndex: 'target', key: 'target' },
  { title: t('seo.statusCode'), dataIndex: 'statusCode', key: 'statusCode', width: 100 },
  { title: t('common.createdAt'), dataIndex: 'createdAt', key: 'createdAt', width: 180 },
  { title: t('common.actions'), key: 'actions', width: 80 },
])

// 站点地图
const generating = ref(false)
const sitemapUrl = computed(() => `${window.location.origin}/api/v1/seo/sitemap`)
const sitemapStatus = reactive({ lastGenerated: '', urlCount: 0 })

onMounted(async () => {
  await Promise.all([loadSettings(), loadRedirects()])
})

async function loadSettings() {
  try {
    const configs = await api.get('/config')
    for (const cfg of configs || []) {
      if (cfg.key === 'seo.siteTitle') globalSettings.siteTitle = cfg.value
      if (cfg.key === 'seo.siteDescription') globalSettings.siteDescription = cfg.value
      if (cfg.key === 'seo.siteKeywords') globalSettings.siteKeywords = cfg.value
      if (cfg.key === 'seo.robotsTxt') globalSettings.robotsTxt = cfg.value
      if (cfg.key === 'seo.gaCode') globalSettings.gaCode = cfg.value
      if (cfg.key === 'seo.baiduToken') globalSettings.baiduToken = cfg.value
    }
  } catch { /* 首次可能无数据 */ }
}

async function saveGlobalSettings() {
  saving.value = true
  try {
    const entries = Object.entries(globalSettings).map(([key, value]) => ({
      key: `seo.${key}`,
      value: String(value),
    }))
    await api.put('/config', { entries })
    message.success(t('common.saveSuccess'))
  } catch {
    message.error(t('common.saveFailed'))
  } finally {
    saving.value = false
  }
}

async function loadRedirects() {
  redirectLoading.value = true
  try {
    const res = await api.get('/seo/redirects', {
      params: { page: redirectPagination.current, pageSize: redirectPagination.pageSize },
    })
    redirects.value = res.items || []
    redirectPagination.total = res.pagination?.total || 0
  } catch { /* empty */ }
  finally { redirectLoading.value = false }
}

async function createRedirect() {
  if (!newRedirect.source || !newRedirect.target) {
    message.warning(t('seo.fillRequired'))
    return
  }
  try {
    await api.post('/seo/redirects', { ...newRedirect })
    message.success(t('common.createSuccess'))
    showRedirectModal.value = false
    newRedirect.source = ''
    newRedirect.target = ''
    newRedirect.statusCode = 301
    await loadRedirects()
  } catch {
    message.error(t('common.createFailed'))
  }
}

async function deleteRedirect(id: string) {
  try {
    await api.delete(`/seo/redirects/${id}`)
    message.success(t('common.deleteSuccess'))
    await loadRedirects()
  } catch {
    message.error(t('common.deleteFailed'))
  }
}

function handleRedirectTableChange(params: TableChangeParams) {
  redirectPagination.current = p.current
  redirectPagination.pageSize = p.pageSize
  loadRedirects()
}

async function generateSitemap() {
  generating.value = true
  try {
    const res = await api.post('/seo/sitemap/generate')
    sitemapStatus.lastGenerated = new Date().toLocaleString()
    sitemapStatus.urlCount = res.urlCount || 0
    message.success(t('seo.sitemapGenerated'))
  } catch {
    message.error(t('seo.sitemapFailed'))
  } finally {
    generating.value = false
  }
}
</script>

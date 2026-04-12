<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h2 class="text-xl font-semibold">{{ t('pluginMarket.title') }}</h2>
      <a-space>
        <a-button @click="showSubmitModal" size="small" type="primary">
          {{ t('pluginMarket.submit') }}
        </a-button>
        <a-button @click="showReviewModal" size="small">
          {{ t('pluginMarket.review') }}
        </a-button>
        <a-button @click="showSandboxAudit" size="small">
          <SafetyOutlined /> {{ t('pluginMarket.sandboxAudit') }}
        </a-button>
        <a-input-search
          v-model:value="keyword"
          :placeholder="t('pluginMarket.searchPlaceholder')"
          style="width: 260px"
          @search="fetchPlugins"
        />
      </a-space>
    </div>

    <!-- 统计 -->
    <a-row :gutter="16" class="mb-6">
      <a-col :span="6">
        <a-card size="small">
          <a-statistic :title="t('pluginMarket.totalPlugins')" :value="plugins.length" />
        </a-card>
      </a-col>
      <a-col :span="6">
        <a-card size="small">
          <a-statistic :title="t('pluginMarket.activePlugins')" :value="activeCount" valueStyle="color: #52c41a" />
        </a-card>
      </a-col>
      <a-col :span="6">
        <a-card size="small">
          <a-statistic :title="t('pluginMarket.installedPlugins')" :value="installedCount" />
        </a-card>
      </a-col>
      <a-col :span="6">
        <a-card size="small">
          <a-statistic :title="t('pluginMarket.healthyPlugins')" :value="healthyCount" valueStyle="color: #52c41a" />
        </a-card>
      </a-col>
    </a-row>

    <a-spin :spinning="loading">
      <a-row :gutter="[16, 16]">
        <a-col v-for="plugin in plugins" :key="plugin.slug" :xs="24" :sm="12" :md="8" :lg="6">
          <a-card hoverable size="small">
            <template #title>
              <div class="flex items-center gap-2">
                <a-tag :color="getStatusColor(plugin)">
                  {{ getStatusLabel(plugin) }}
                </a-tag>
                <span class="font-medium">{{ plugin.name }}</span>
              </div>
            </template>
            <template #extra>
              <a-tooltip v-if="plugin.health !== undefined" :title="plugin.health ? t('pluginMarket.healthy') : t('pluginMarket.unhealthy')">
                <a-badge :status="plugin.health ? 'success' : 'error'" />
              </a-tooltip>
            </template>

            <p class="text-gray-500 text-sm mb-3 min-h-[40px]">{{ plugin.description || t('pluginMarket.noDescription') }}</p>

            <div class="flex items-center justify-between text-xs text-gray-400 mb-1">
              <span>v{{ plugin.version }}</span>
              <span>{{ plugin.author || 'Unknown' }}</span>
            </div>

            <div v-if="plugin.hooks?.length" class="text-xs text-gray-400 mb-3">
              Hooks: {{ plugin.hooks.join(', ') }}
            </div>

            <div class="flex gap-2">
              <a-button type="link" size="small" @click="showDetail(plugin)">
                {{ t('common.detail') }}
              </a-button>
              <a-button
                v-if="!plugin.installed"
                type="primary"
                size="small"
                :loading="installing === plugin.slug"
                @click="installPlugin(plugin.slug)"
              >
                {{ t('pluginMarket.install') }}
              </a-button>
              <template v-else>
                <a-button
                  size="small"
                  :type="plugin.active ? 'default' : 'primary'"
                  :loading="toggling === plugin.slug"
                  @click="togglePlugin(plugin.slug, !plugin.active)"
                >
                  {{ plugin.active ? t('pluginMarket.disable') : t('pluginMarket.enable') }}
                </a-button>
                <a-popconfirm
                  :title="t('pluginMarket.uninstallConfirm')"
                  @confirm="uninstallPlugin(plugin.slug)"
                >
                  <a-button size="small" danger>{{ t('pluginMarket.uninstall') }}</a-button>
                </a-popconfirm>
              </template>
            </div>
          </a-card>
        </a-col>
      </a-row>

      <a-empty v-if="!loading && plugins.length === 0" :description="t('pluginMarket.noPlugins')" />
    </a-spin>

    <!-- 详情弹窗 -->
    <a-modal v-model:open="detailVisible" :title="selectedPlugin?.name" width="640px" :footer="null">
      <template v-if="selectedPlugin">
        <a-descriptions :column="1" bordered size="small">
          <a-descriptions-item :label="t('pluginMarket.slug')">{{ selectedPlugin.slug }}</a-descriptions-item>
          <a-descriptions-item :label="t('pluginMarket.version')">v{{ selectedPlugin.version }}</a-descriptions-item>
          <a-descriptions-item :label="t('pluginMarket.author')">{{ selectedPlugin.author || '-' }}</a-descriptions-item>
          <a-descriptions-item :label="t('pluginMarket.status')">
            <a-tag :color="getStatusColor(selectedPlugin)">{{ getStatusLabel(selectedPlugin) }}</a-tag>
          </a-descriptions-item>
          <a-descriptions-item :label="t('pluginMarket.description')">{{ selectedPlugin.description || '-' }}</a-descriptions-item>
          <a-descriptions-item :label="t('pluginMarket.source')">{{ selectedPlugin.source || 'local' }}</a-descriptions-item>
          <a-descriptions-item :label="t('pluginMarket.hooks')">
            <a-tag v-for="h in (selectedPlugin.hooks || [])" :key="h" size="small">{{ h }}</a-tag>
            <span v-if="!selectedPlugin.hooks?.length">-</span>
          </a-descriptions-item>
          <a-descriptions-item :label="t('pluginMarket.permissions')">
            <a-tag v-for="p in (selectedPlugin.permissions || [])" :key="p" size="small" color="orange">{{ p }}</a-tag>
            <span v-if="!selectedPlugin.permissions?.length">-</span>
          </a-descriptions-item>
          <a-descriptions-item :label="t('pluginMarket.loadedAt')">
            {{ selectedPlugin.loadedAt || '-' }}
          </a-descriptions-item>
        </a-descriptions>
      </template>
    </a-modal>

    <!-- 沙箱审计日志弹窗 -->
    <a-modal v-model:open="auditVisible" :title="t('pluginMarket.sandboxAudit')" width="800px" :footer="null">
      <a-table
        :columns="auditColumns"
        :data-source="auditLogs"
        :loading="auditLoading"
        size="small"
        :pagination="{ pageSize: 20 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'event'">
            <a-tag :color="getEventColor(record.event)">{{ record.event }}</a-tag>
          </template>
        </template>
      </a-table>
    </a-modal>

    <!-- 提交插件弹窗 -->
    <a-modal v-model:open="submitVisible" :title="t('pluginMarket.submitTitle')" width="640px" @ok="handleSubmit" :confirm-loading="submitting">
      <a-form :model="submitForm" layout="vertical">
        <a-form-item :label="t('pluginMarket.slug')" required>
          <a-input v-model:value="submitForm.slug" placeholder="my-plugin" :maxlength="50" />
        </a-form-item>
        <a-form-item :label="t('pluginMarket.pluginName')" required>
          <a-input v-model:value="submitForm.name" :maxlength="100" />
        </a-form-item>
        <a-row :gutter="16">
          <a-col :span="12">
            <a-form-item :label="t('pluginMarket.version')" required>
              <a-input v-model:value="submitForm.version" placeholder="1.0.0" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item :label="t('pluginMarket.author')" required>
              <a-input v-model:value="submitForm.author" :maxlength="100" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-form-item :label="t('pluginMarket.description')" required>
          <a-textarea v-model:value="submitForm.description" :rows="3" :maxlength="500" show-count />
        </a-form-item>
        <a-row :gutter="16">
          <a-col :span="12">
            <a-form-item :label="t('pluginMarket.homepage')">
              <a-input v-model:value="submitForm.homepage" placeholder="https://..." />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item :label="t('pluginMarket.repoUrl')">
              <a-input v-model:value="submitForm.repoUrl" placeholder="https://github.com/..." />
            </a-form-item>
          </a-col>
        </a-row>
        <a-form-item :label="t('pluginMarket.sourceCode')">
          <a-textarea v-model:value="submitForm.sourceCode" :rows="6" placeholder="export default { install(ctx) { ... } }" />
        </a-form-item>
      </a-form>
    </a-modal>

    <!-- 审核弹窗 -->
    <a-modal v-model:open="reviewVisible" :title="t('pluginMarket.reviewTitle')" width="900px" :footer="null">
      <a-table
        :columns="reviewColumns"
        :data-source="submissions"
        :loading="reviewLoading"
        size="small"
        :pagination="{ pageSize: 10 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'status'">
            <a-tag :color="record.status === 'pending' ? 'orange' : record.status === 'approved' ? 'green' : 'red'">
              {{ t(`pluginMarket.submission_${record.status}`) }}
            </a-tag>
          </template>
          <template v-if="column.key === 'action' && record.status === 'pending'">
            <a-space>
              <a-popconfirm :title="t('pluginMarket.approveConfirm')" @confirm="reviewSubmission(record.id, 'approve')">
                <a-button size="small" type="primary">{{ t('pluginMarket.approve') }}</a-button>
              </a-popconfirm>
              <a-popconfirm :title="t('pluginMarket.rejectConfirm')" @confirm="reviewSubmission(record.id, 'reject')">
                <a-button size="small" danger>{{ t('pluginMarket.reject') }}</a-button>
              </a-popconfirm>
            </a-space>
          </template>
        </template>
      </a-table>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import { SafetyOutlined } from '@ant-design/icons-vue'
import api from '@/api'
import type { TablePagination, TableSorter, TableChangeParams, BaseRecord, ApiResponse } from '../../types/antd'

const { t } = useI18n()

interface PluginEntry {
  slug: string
  name: string
  version: string
  description: string
  author: string
  source: string
  installed: boolean
  active: boolean
  health?: boolean
  hooks?: string[]
  permissions?: string[]
  loadedAt?: string
}

const plugins = ref<PluginEntry[]>([])
const loading = ref(false)
const keyword = ref('')
const installing = ref('')
const toggling = ref('')
const detailVisible = ref(false)
const selectedPlugin = ref<PluginEntry | null>(null)
const auditVisible = ref(false)
const auditLoading = ref(false)
const auditLogs = ref<any[]>([])

const activeCount = computed(() => plugins.value.filter(p => p.active).length)
const installedCount = computed(() => plugins.value.filter(p => p.installed).length)
const healthyCount = computed(() => plugins.value.filter(p => p.installed && p.health !== false).length)

const auditColumns = [
  { title: 'Time', dataIndex: 'timestamp', key: 'timestamp', width: 180 },
  { title: 'Plugin', dataIndex: 'plugin', key: 'plugin', width: 150 },
  { title: 'Event', dataIndex: 'event', key: 'event', width: 120 },
  { title: 'Detail', dataIndex: 'detail', key: 'detail' },
  { title: 'Duration', dataIndex: 'durationMs', key: 'durationMs', width: 100 },
]

function getStatusColor(p: PluginEntry) {
  if (p.active) return 'green'
  if (p.installed) return 'orange'
  return 'default'
}

function getStatusLabel(p: PluginEntry) {
  if (p.active) return t('pluginMarket.active')
  if (p.installed) return t('pluginMarket.installed')
  return t('pluginMarket.notInstalled')
}

function getEventColor(event: string) {
  switch (event) {
    case 'success': return 'green'
    case 'error': return 'red'
    case 'timeout': return 'orange'
    case 'blocked_module': return 'volcano'
    default: return 'default'
  }
}

async function fetchPlugins() {
  loading.value = true
  try {
    const res = await api.get('/plugin-registry', { params: { q: keyword.value || undefined } })
    plugins.value = res.items || res.data?.items || []
  } catch {
    message.error(t('pluginMarket.loadFailed'))
  } finally {
    loading.value = false }
}

async function installPlugin(slug: string) {
  installing.value = slug
  try {
    await api.post('/plugin-registry/install', { slug })
    message.success(t('pluginMarket.installSuccess'))
    await fetchPlugins()
  } catch (e: Error) {
    message.error(((e as any)?.response?.data?.message || (e as Error)?.message) || t('pluginMarket.installFailed'))
  } finally { installing.value = '' }
}

async function uninstallPlugin(slug: string) {
  try {
    await api.post('/plugin-registry/uninstall', { slug })
    message.success(t('pluginMarket.uninstallSuccess'))
    await fetchPlugins()
  } catch { message.error(t('pluginMarket.uninstallFailed')) }
}

async function togglePlugin(slug: string, active: boolean) {
  toggling.value = slug
  try {
    await api.post('/plugin-registry/toggle', { slug, active })
    message.success(active ? t('pluginMarket.enableSuccess') : t('pluginMarket.disableSuccess'))
    await fetchPlugins()
  } catch { message.error(t('pluginMarket.toggleFailed')) }
  finally { toggling.value = '' }
}

function showDetail(plugin: PluginEntry) {
  selectedPlugin.value = plugin
  detailVisible.value = true
}

async function showSandboxAudit() {
  auditVisible.value = true
  auditLoading.value = true
  try {
    const res = await api.get('/sandbox/audit', { params: { count: 100 } })
    auditLogs.value = res.data || res || []
  } catch { /* empty */ }
  finally { auditLoading.value = false }
}

// ─── 提交插件 ───
const submitVisible = ref(false)
const submitting = ref(false)
const submitForm = ref({
  slug: '',
  name: '',
  version: '1.0.0',
  description: '',
  author: '',
  homepage: '',
  repoUrl: '',
  sourceCode: '',
})

function showSubmitModal() {
  submitForm.value = { slug: '', name: '', version: '1.0.0', description: '', author: '', homepage: '', repoUrl: '', sourceCode: '' }
  submitVisible.value = true
}

async function handleSubmit() {
  const f = submitForm.value
  if (!f.slug || !f.name || !f.version || !f.description || !f.author) {
    message.warning(t('pluginMarket.fillRequired'))
    return
  }
  submitting.value = true
  try {
    await api.post('/plugin-registry/submit', f)
    message.success(t('pluginMarket.submitSuccess'))
    submitVisible.value = false
  } catch (e: unknown) {
    message.error(((e as any)?.response?.data?.message || (e as Error)?.message) || t('pluginMarket.submitFailed'))
  } finally { submitting.value = false }
}

// ─── 审核 ───
const reviewVisible = ref(false)
const reviewLoading = ref(false)
const submissions = ref<any[]>([])
const reviewColumns = [
  { title: 'Slug', dataIndex: 'slug', key: 'slug', width: 120 },
  { title: 'Name', dataIndex: 'name', key: 'name', width: 120 },
  { title: 'Version', dataIndex: 'version', key: 'version', width: 80 },
  { title: 'Author', dataIndex: 'author', key: 'author', width: 100 },
  { title: 'Status', dataIndex: 'status', key: 'status', width: 90 },
  { title: 'Submitted', dataIndex: 'createdAt', key: 'createdAt', width: 160 },
  { title: 'Action', key: 'action', width: 160 },
]

async function showReviewModal() {
  reviewVisible.value = true
  reviewLoading.value = true
  try {
    const res = await api.get('/plugin-registry/submissions')
    submissions.value = res.data?.items || res.items || []
  } catch { message.error(t('pluginMarket.loadFailed')) }
  finally { reviewLoading.value = false }
}

async function reviewSubmission(id: string, action: 'approve' | 'reject') {
  try {
    await api.post('/plugin-registry/review', { id, action })
    message.success(action === 'approve' ? t('pluginMarket.approved') : t('pluginMarket.rejected'))
    await showReviewModal()
    await fetchPlugins()
  } catch (e: unknown) {
    message.error(((e as any)?.response?.data?.message || (e as Error)?.message) || t('pluginMarket.reviewFailed'))
  }
}

onMounted(fetchPlugins)
</script>

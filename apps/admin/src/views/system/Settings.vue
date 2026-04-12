<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">{{ t('settings.title') }}</h2>

    <a-tabs v-model:activeKey="activeTab">
      <!-- 站点设置 -->
      <a-tab-pane key="site" :tab="t('settings.site')">
        <a-form :model="siteForm" layout="vertical" @finish="saveSite">
          <a-row :gutter="24">
            <a-col :span="12">
              <a-form-item :label="t('settings.siteName')" name="site.name">
                <a-input v-model:value="siteForm['site.name']" :placeholder="t('settings.siteNamePlaceholder')" />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item :label="t('settings.timezone')" name="site.timezone">
                <a-select v-model:value="siteForm['site.timezone']" :options="timezones" />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item :label="t('settings.language')" name="site.language">
                <a-select v-model:value="siteForm['site.language']" :options="languages" />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item :label="t('settings.theme')" name="theme.active">
                <a-select v-model:value="siteForm['theme.active']" :options="themes" />
              </a-form-item>
            </a-col>
          </a-row>
          <a-button type="primary" html-type="submit" :loading="saving">{{ t('settings.saveSite') }}</a-button>
        </a-form>
      </a-tab-pane>

      <!-- SEO 设置 -->
      <a-tab-pane key="seo" :tab="t('settings.seo')">
        <a-form :model="seoForm" layout="vertical" @finish="saveSeo">
          <a-form-item :label="t('settings.seoTitleSuffix')" name="seo.title_suffix">
            <a-input v-model:value="seoForm['seo.title_suffix']" placeholder=" - My Site" />
          </a-form-item>
          <a-row :gutter="24">
            <a-col :span="12">
              <a-form-item :label="t('settings.enableSitemap')">
                <a-switch
                  v-model:checked="seoForm._sitemap"
                  @change="seoForm['seo.enable_sitemap'] = seoForm._sitemap ? '1' : '0'"
                />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item :label="t('settings.enableRobots')">
                <a-switch
                  v-model:checked="seoForm._robots"
                  @change="seoForm['seo.enable_robots'] = seoForm._robots ? '1' : '0'"
                />
              </a-form-item>
            </a-col>
          </a-row>
          <a-button type="primary" html-type="submit" :loading="saving">{{ t('settings.saveSeo') }}</a-button>
        </a-form>
      </a-tab-pane>

      <!-- 会员设置 -->
      <a-tab-pane key="member" :tab="t('settings.member')">
        <a-form :model="memberForm" layout="vertical" @finish="saveMember">
          <a-row :gutter="24">
            <a-col :span="12">
              <a-form-item :label="t('settings.enableRegister')">
                <a-switch
                  v-model:checked="memberForm._register"
                  @change="memberForm['member.enable_register'] = memberForm._register ? '1' : '0'"
                />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item :label="t('settings.defaultRole')" name="member.default_role">
                <a-select v-model:value="memberForm['member.default_role']" :options="roleOptions" />
              </a-form-item>
            </a-col>
          </a-row>
          <a-button type="primary" html-type="submit" :loading="saving">{{ t('settings.saveMember') }}</a-button>
        </a-form>
      </a-tab-pane>

      <!-- 系统信息 -->
      <a-tab-pane key="info" :tab="t('settings.info')">
        <a-descriptions :column="2" bordered>
          <a-descriptions-item :label="t('settings.version')">{{ systemInfo.version }}</a-descriptions-item>
          <a-descriptions-item :label="t('settings.nodeVersion')">{{ systemInfo.node }}</a-descriptions-item>
          <a-descriptions-item :label="t('settings.platform')">{{ systemInfo.platform }}</a-descriptions-item>
          <a-descriptions-item :label="t('settings.uptime')">{{ formatUptime(systemInfo.uptime) }}</a-descriptions-item>
          <a-descriptions-item :label="t('settings.memRss')">{{ systemInfo.memory?.rss }}</a-descriptions-item>
          <a-descriptions-item :label="t('settings.memHeap')">{{ systemInfo.memory?.heap }}</a-descriptions-item>
          <a-descriptions-item :label="t('settings.env')">{{ systemInfo.env }}</a-descriptions-item>
        </a-descriptions>

        <h3 class="text-lg font-semibold mt-8 mb-4">{{ t('settings.cleanup') }}</h3>
        <a-table :columns="cleanupColumns" :data-source="cleanupJobs" :pagination="false" size="small" :scroll="{ x: 'max-content' }">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'action'">
              <a-button size="small" type="link" @click="runCleanup(record.key)">{{ t('settings.execute') }}</a-button>
            </template>
          </template>
        </a-table>
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, computed } from 'vue'
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import api from '@/api'

const { t } = useI18n()
const activeTab = ref('site')
const saving = ref(false)
const configs = ref<unknown[]>([])

// ---- 站点设置 ----
const siteForm = reactive<Record<string, unknown>>({
  'site.name': '',
  'site.timezone': 'Asia/Shanghai',
  'site.language': 'zh-CN',
  'theme.active': 'default',
})

const timezones = [
  { label: 'Asia/Shanghai (UTC+8)', value: 'Asia/Shanghai' },
  { label: 'Asia/Tokyo (UTC+9)', value: 'Asia/Tokyo' },
  { label: 'America/New_York (UTC-5)', value: 'America/New_York' },
  { label: 'Europe/London (UTC+0)', value: 'Europe/London' },
]

const languages = computed(() => [
  { label: t('settings.langZhCN'), value: 'zh-CN' },
  { label: t('settings.langEnUS'), value: 'en-US' },
  { label: t('settings.langJaJP'), value: 'ja-JP' },
])

const themes = computed(() => [{ label: t('settings.defaultTheme'), value: 'default' }])

// ---- SEO 设置 ----
const seoForm = reactive<Record<string, unknown>>({
  'seo.title_suffix': '',
  'seo.enable_sitemap': '1',
  'seo.enable_robots': '1',
  _sitemap: true,
  _robots: true,
})

// ---- 会员设置 ----
const memberForm = reactive<Record<string, unknown>>({
  'member.enable_register': '1',
  'member.default_role': 'member',
  _register: true,
})

const roleOptions = computed(() => [{ label: t('settings.normalMember'), value: 'member' }])

// ---- 系统信息 ----
const systemInfo = ref<unknown>({})
const cleanupJobs = ref<unknown[]>([])
const cleanupColumns = computed(() => [
  { title: t('settings.taskName'), dataIndex: 'name', key: 'name' },
  { title: t('settings.taskDesc'), dataIndex: 'description', key: 'description' },
  { title: t('common.action'), key: 'action', width: 100 },
])

// ---- 加载数据 ----
onMounted(async () => {
  try {
    const [configData, infoData, jobsData] = await Promise.all([
      api.get('/config'),
      api.get('/system/info').catch(() => ({})),
      api.get('/system/cleanup/jobs').catch(() => []),
    ])
    configs.value = configData || []

    // 填充表单
    for (const cfg of configs.value) {
      if (cfg.key in siteForm) siteForm[cfg.key] = cfg.value
      if (cfg.key in seoForm) seoForm[cfg.key] = cfg.value
      if (cfg.key in memberForm) memberForm[cfg.key] = cfg.value
    }
    // 同步 switch 状态
    seoForm._sitemap = seoForm['seo.enable_sitemap'] === '1'
    seoForm._robots = seoForm['seo.enable_robots'] === '1'
    memberForm._register = memberForm['member.enable_register'] === '1'

    systemInfo.value = infoData
    cleanupJobs.value = jobsData || []
  } catch {
    /* 忽略 */
  }
})

// ---- 保存 ----
async function saveConfig(data: Record<string, unknown>) {
  saving.value = true
  try {
    // 只提交实际配置项（排除内部 _ 前缀字段）
    const payload: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(data)) {
      if (!k.startsWith('_')) payload[k] = v
    }
    await api.put('/config', payload)
    message.success(t('settings.saveSuccess'))
  } catch {
    message.error(t('common.failed'))
  } finally {
    saving.value = false
  }
}

function saveSite() {
  return saveConfig(siteForm)
}
function saveSeo() {
  return saveConfig(seoForm)
}
function saveMember() {
  return saveConfig(memberForm)
}

// ---- 清理任务 ----
async function runCleanup(job: string) {
  try {
    await api.post(`/system/cleanup/${job}`)
    message.success(t('settings.cleanupDone'))
  } catch {
    message.error(t('settings.execFailed'))
  }
}

// ---- 工具 ----
function formatUptime(seconds?: number): string {
  if (!seconds) return '-'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return `${h} ${t('settings.hours')} ${m} ${t('settings.minutes')}`
}
</script>

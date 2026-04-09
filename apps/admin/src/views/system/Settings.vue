<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">系统设置</h2>

    <a-tabs v-model:activeKey="activeTab">
      <!-- 站点设置 -->
      <a-tab-pane key="site" tab="站点设置">
        <a-form :model="siteForm" layout="vertical" @finish="saveSite">
          <a-row :gutter="24">
            <a-col :span="12">
              <a-form-item label="站点名称" name="site.name">
                <a-input v-model:value="siteForm['site.name']" placeholder="请输入站点名称" />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item label="时区" name="site.timezone">
                <a-select v-model:value="siteForm['site.timezone']" :options="timezones" />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item label="语言" name="site.language">
                <a-select v-model:value="siteForm['site.language']" :options="languages" />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item label="主题" name="theme.active">
                <a-select v-model:value="siteForm['theme.active']" :options="themes" />
              </a-form-item>
            </a-col>
          </a-row>
          <a-button type="primary" html-type="submit" :loading="saving">保存设置</a-button>
        </a-form>
      </a-tab-pane>

      <!-- SEO 设置 -->
      <a-tab-pane key="seo" tab="SEO 设置">
        <a-form :model="seoForm" layout="vertical" @finish="saveSeo">
          <a-form-item label="标题后缀" name="seo.title_suffix">
            <a-input v-model:value="seoForm['seo.title_suffix']" placeholder=" - My Site" />
          </a-form-item>
          <a-row :gutter="24">
            <a-col :span="12">
              <a-form-item label="启用 Sitemap">
                <a-switch v-model:checked="seoForm._sitemap" @change="seoForm['seo.enable_sitemap'] = seoForm._sitemap ? '1' : '0'" />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item label="启用 Robots.txt">
                <a-switch v-model:checked="seoForm._robots" @change="seoForm['seo.enable_robots'] = seoForm._robots ? '1' : '0'" />
              </a-form-item>
            </a-col>
          </a-row>
          <a-button type="primary" html-type="submit" :loading="saving">保存 SEO 设置</a-button>
        </a-form>
      </a-tab-pane>

      <!-- 会员设置 -->
      <a-tab-pane key="member" tab="会员设置">
        <a-form :model="memberForm" layout="vertical" @finish="saveMember">
          <a-row :gutter="24">
            <a-col :span="12">
              <a-form-item label="开放注册">
                <a-switch v-model:checked="memberForm._register" @change="memberForm['member.enable_register'] = memberForm._register ? '1' : '0'" />
              </a-form-item>
            </a-col>
            <a-col :span="12">
              <a-form-item label="默认角色" name="member.default_role">
                <a-select v-model:value="memberForm['member.default_role']" :options="roleOptions" />
              </a-form-item>
            </a-col>
          </a-row>
          <a-button type="primary" html-type="submit" :loading="saving">保存会员设置</a-button>
        </a-form>
      </a-tab-pane>

      <!-- 系统信息 -->
      <a-tab-pane key="info" tab="系统信息">
        <a-descriptions :column="2" bordered>
          <a-descriptions-item label="系统版本">{{ systemInfo.version }}</a-descriptions-item>
          <a-descriptions-item label="Node.js">{{ systemInfo.node }}</a-descriptions-item>
          <a-descriptions-item label="运行平台">{{ systemInfo.platform }}</a-descriptions-item>
          <a-descriptions-item label="运行时间">{{ formatUptime(systemInfo.uptime) }}</a-descriptions-item>
          <a-descriptions-item label="内存占用">{{ systemInfo.memory?.rss }}</a-descriptions-item>
          <a-descriptions-item label="堆内存">{{ systemInfo.memory?.heap }}</a-descriptions-item>
          <a-descriptions-item label="运行环境">{{ systemInfo.env }}</a-descriptions-item>
        </a-descriptions>

        <h3 class="text-lg font-semibold mt-8 mb-4">清理任务</h3>
        <a-table :columns="cleanupColumns" :data-source="cleanupJobs" :pagination="false" size="small">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'action'">
              <a-button size="small" type="link" @click="runCleanup(record.key)">执行</a-button>
            </template>
          </template>
        </a-table>
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { message } from 'ant-design-vue'
import api from '@/api'

const activeTab = ref('site')
const saving = ref(false)
const configs = ref<any[]>([])

// ---- 站点设置 ----
const siteForm = reactive<Record<string, any>>({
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

const languages = [
  { label: '简体中文', value: 'zh-CN' },
  { label: 'English', value: 'en-US' },
  { label: '日本語', value: 'ja-JP' },
]

const themes = [
  { label: '默认主题', value: 'default' },
]

// ---- SEO 设置 ----
const seoForm = reactive<Record<string, any>>({
  'seo.title_suffix': '',
  'seo.enable_sitemap': '1',
  'seo.enable_robots': '1',
  _sitemap: true,
  _robots: true,
})

// ---- 会员设置 ----
const memberForm = reactive<Record<string, any>>({
  'member.enable_register': '1',
  'member.default_role': 'member',
  _register: true,
})

const roleOptions = [
  { label: '普通会员', value: 'member' },
]

// ---- 系统信息 ----
const systemInfo = ref<any>({})
const cleanupJobs = ref<any[]>([])
const cleanupColumns = [
  { title: '任务名称', dataIndex: 'name', key: 'name' },
  { title: '说明', dataIndex: 'description', key: 'description' },
  { title: '操作', key: 'action', width: 100 },
]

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
  } catch { /* 忽略 */ }
})

// ---- 保存 ----
async function saveConfig(data: Record<string, any>) {
  saving.value = true
  try {
    // 只提交实际配置项（排除内部 _ 前缀字段）
    const payload: Record<string, any> = {}
    for (const [k, v] of Object.entries(data)) {
      if (!k.startsWith('_')) payload[k] = v
    }
    await api.put('/config', payload)
    message.success('设置已保存')
  } catch {
    message.error('保存失败')
  } finally {
    saving.value = false
  }
}

function saveSite() { return saveConfig(siteForm) }
function saveSeo() { return saveConfig(seoForm) }
function saveMember() { return saveConfig(memberForm) }

// ---- 清理任务 ----
async function runCleanup(job: string) {
  try {
    await api.post(`/system/cleanup/${job}`)
    message.success('清理任务已执行')
  } catch {
    message.error('执行失败')
  }
}

// ---- 工具 ----
function formatUptime(seconds?: number): string {
  if (!seconds) return '-'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return `${h} 小时 ${m} 分钟`
}
</script>

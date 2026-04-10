<template>
  <div>
    <div class="flex items-center justify-between mb-6">
      <h2 class="text-xl font-semibold">插件市场</h2>
      <a-input-search
        v-model:value="keyword"
        placeholder="搜索插件..."
        style="width: 260px"
        @search="fetchPlugins"
      />
    </div>

    <a-spin :spinning="loading">
      <a-row :gutter="[16, 16]">
        <a-col v-for="plugin in plugins" :key="plugin.slug" :xs="24" :sm="12" :md="8" :lg="6">
          <a-card hoverable size="small">
            <template #title>
              <div class="flex items-center gap-2">
                <a-tag :color="plugin.active ? 'green' : plugin.installed ? 'orange' : 'default'">
                  {{ plugin.active ? '已启用' : plugin.installed ? '已安装' : '未安装' }}
                </a-tag>
                <span class="font-medium">{{ plugin.name }}</span>
              </div>
            </template>

            <p class="text-gray-500 text-sm mb-3 min-h-[40px]">{{ plugin.description || '暂无描述' }}</p>

            <div class="flex items-center justify-between text-xs text-gray-400 mb-3">
              <span>v{{ plugin.version }}</span>
              <span>{{ plugin.author }}</span>
            </div>

            <div class="flex gap-2">
              <a-button
                v-if="!plugin.installed"
                type="primary"
                size="small"
                :loading="installing === plugin.slug"
                @click="installPlugin(plugin.slug)"
              >
                安装
              </a-button>
              <template v-else>
                <a-button
                  size="small"
                  :type="plugin.active ? 'default' : 'primary'"
                  @click="togglePlugin(plugin.slug, !plugin.active)"
                >
                  {{ plugin.active ? '禁用' : '启用' }}
                </a-button>
                <a-popconfirm
                  title="确定卸载此插件？"
                  @confirm="uninstallPlugin(plugin.slug)"
                >
                  <a-button size="small" danger>卸载</a-button>
                </a-popconfirm>
              </template>
            </div>
          </a-card>
        </a-col>
      </a-row>

      <a-empty v-if="!loading && plugins.length === 0" description="没有找到插件" />
    </a-spin>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { message } from 'ant-design-vue'
import { useApi } from '@/composables/useApi'

interface PluginEntry {
  slug: string
  name: string
  version: string
  description: string
  author: string
  source: string
  installed: boolean
  active: boolean
}

const api = useApi()
const plugins = ref<PluginEntry[]>([])
const loading = ref(false)
const keyword = ref('')
const installing = ref('')

async function fetchPlugins() {
  loading.value = true
  try {
    const res = await api.get('/plugin-registry', { params: { q: keyword.value || undefined } })
    plugins.value = res.data?.data?.items || []
  } catch {
    message.error('加载插件列表失败')
  } finally {
    loading.value = false
  }
}

async function installPlugin(slug: string) {
  installing.value = slug
  try {
    await api.post('/plugin-registry/install', { slug })
    message.success('安装成功')
    await fetchPlugins()
  } catch (e: unknown) {
    message.error(e?.response?.data?.message || '安装失败')
  } finally {
    installing.value = ''
  }
}

async function uninstallPlugin(slug: string) {
  try {
    await api.post('/plugin-registry/uninstall', { slug })
    message.success('已卸载')
    await fetchPlugins()
  } catch {
    message.error('卸载失败')
  }
}

async function togglePlugin(slug: string, active: boolean) {
  try {
    await api.post('/plugin-registry/toggle', { slug, active })
    message.success(active ? '已启用' : '已禁用')
    await fetchPlugins()
  } catch {
    message.error('操作失败')
  }
}

onMounted(fetchPlugins)
</script>

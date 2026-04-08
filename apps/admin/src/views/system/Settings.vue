<template>
  <div>
    <h2 class="text-2xl font-bold mb-6">系统设置</h2>
    <a-tabs v-model:activeKey="activeTab">
      <a-tab-pane key="site" tab="站点设置">
        <a-form :model="siteForm" layout="vertical" @finish="handleSaveSite">
          <a-form-item label="站点名称"><a-input v-model:value="siteForm['site.name']" /></a-form-item>
          <a-form-item label="站点描述"><a-textarea v-model:value="siteForm['site.description']" :rows="3" /></a-form-item>
          <a-form-item label="ICP 备案号"><a-input v-model:value="siteForm['site.icp']" /></a-form-item>
          <a-form-item><a-button type="primary" html-type="submit">保存</a-button></a-form-item>
        </a-form>
      </a-tab-pane>
      <a-tab-pane key="seo" tab="SEO 设置">
        <a-form :model="seoForm" layout="vertical" @finish="handleSaveSeo">
          <a-form-item label="标题后缀"><a-input v-model:value="seoForm['seo.title_suffix']" /></a-form-item>
          <a-form-item>
            <a-switch v-model:checked="seoForm['seo.enable_sitemap']" /> 启用 Sitemap
          </a-form-item>
          <a-form-item><a-button type="primary" html-type="submit">保存</a-button></a-form-item>
        </a-form>
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { message } from 'ant-design-vue'
import api from '@/api'

const activeTab = ref('site')
const siteForm = reactive<Record<string, any>>({})
const seoForm = reactive<Record<string, any>>({})

onMounted(async () => {
  try {
    const res = await api.get('/config')
    const configs: any[] = res.data || []
    configs.forEach((c: any) => {
      if (c.key.startsWith('site.')) siteForm[c.key] = c.value
      if (c.key.startsWith('seo.')) seoForm[c.key] = c.value === '1' ? true : c.value
    })
  } catch { /* 忽略 */ }
})

async function handleSaveSite() {
  await api.put('/config', siteForm)
  message.success('保存成功')
}

async function handleSaveSeo() {
  const data = { ...seoForm }
  Object.keys(data).forEach(k => { if (typeof data[k] === 'boolean') data[k] = data[k] ? '1' : '0' })
  await api.put('/config', data)
  message.success('保存成功')
}
</script>

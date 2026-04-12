<template>
  <div>
    <div class="flex justify-between items-center mb-6">
      <h2 class="text-2xl font-bold">{{ t('navigation.title') }}</h2>
      <a-button type="primary" @click="showModal()">{{ t('navigation.create') }}</a-button>
    </div>

    <a-table :columns="columns" :data-source="navigations" :loading="loading" row-key="id" :scroll="{ x: 'max-content' }">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'location'">
          <a-tag :color="record.location === 'header' ? 'blue' : 'green'">
            {{ record.location === 'header' ? t('navigation.header') : t('navigation.footer') }}
          </a-tag>
        </template>
        <template v-if="column.key === 'items'">
          {{ JSON.parse(record.items || '[]').length }} {{ t('navigation.linksCount') }}
        </template>
        <template v-if="column.key === 'action'">
          <a-space>
            <a-button type="link" size="small" @click="showModal(record)">{{ t('common.edit') }}</a-button>
            <a-popconfirm :title="t('navigation.confirmDelete')" @confirm="handleDelete(record.id)">
              <a-button type="link" size="small" danger>{{ t('common.delete') }}</a-button>
            </a-popconfirm>
          </a-space>
        </template>
      </template>
    </a-table>

    <!-- 编辑弹窗 -->
    <a-modal
      v-model:open="modalVisible"
      :title="editingId ? t('navigation.edit') : t('navigation.create')"
      @ok="handleSave"
      :confirm-loading="saving"
    >
      <a-form :model="form" layout="vertical">
        <a-form-item :label="t('navigation.navName')" required>
          <a-input v-model:value="form.name" :placeholder="t('navigation.navNamePlaceholder')" />
        </a-form-item>
        <a-form-item :label="t('navigation.location')" required>
          <a-select
            v-model:value="form.location"
            :options="[
              { label: t('navigation.header'), value: 'header' },
              { label: t('navigation.footer'), value: 'footer' },
            ]"
          />
        </a-form-item>
        <a-form-item :label="t('navigation.linkList')">
          <div v-for="(item, index) in navItems" :key="index" class="flex gap-2 mb-2">
            <a-input v-model:value="item.label" :placeholder="t('navigation.linkNamePlaceholder')" class="flex-1" />
            <a-input v-model:value="item.url" :placeholder="t('navigation.linkUrlPlaceholder')" class="flex-1" />
            <a-button type="text" danger @click="navItems.splice(index, 1)">{{ t('common.delete') }}</a-button>
          </div>
          <a-button type="dashed" block @click="navItems.push({ label: '', url: '' })">{{
            t('navigation.addLink')
          }}</a-button>
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, computed } from 'vue'
import { message } from 'ant-design-vue'
import { useI18n } from 'vue-i18n'
import api from '@/api'

interface NavItem {
  label: string
  url: string
}

const { t } = useI18n()
const loading = ref(false)
const saving = ref(false)
const modalVisible = ref(false)
const editingId = ref<string | null>(null)
const navigations = ref<any[]>([])
const navItems = ref<NavItem[]>([])

const form = reactive({ name: '', location: 'header' })

const columns = computed(() => [
  { title: t('common.name'), dataIndex: 'name', key: 'name' },
  { title: t('navigation.location'), dataIndex: 'location', key: 'location', width: 100 },
  { title: t('navigation.linkList'), key: 'items', width: 100 },
  { title: t('common.title'), dataIndex: 'updatedAt', key: 'updatedAt', width: 180 },
  { title: t('common.action'), key: 'action', width: 160 },
])

onMounted(loadData)

async function loadData() {
  loading.value = true
  try {
    navigations.value = await api.get('/navigations')
  } catch {
    message.error(t('log.loadFailed'))
  } finally {
    loading.value = false
  }
}

function showModal(record?: unknown) {
  if (record) {
    editingId.value = record.id
    form.name = record.name
    form.location = record.location
    navItems.value = JSON.parse(record.items || '[]')
  } else {
    editingId.value = null
    form.name = ''
    form.location = 'header'
    navItems.value = [{ label: t('navigation.home'), url: '/' }]
  }
  modalVisible.value = true
}

async function handleSave() {
  if (!form.name) return message.warning(t('navigation.inputNavName'))
  saving.value = true
  try {
    const data = { ...form, items: JSON.stringify(navItems.value) }
    if (editingId.value) {
      await api.put(`/navigations/${editingId.value}`, data)
    } else {
      await api.post('/navigations', data)
    }
    message.success(t('navigation.saveSuccess'))
    modalVisible.value = false
    loadData()
  } catch {
    message.error(t('navigation.saveFailed'))
  } finally {
    saving.value = false
  }
}

async function handleDelete(id: string) {
  try {
    await api.delete(`/navigations/${id}`)
    message.success(t('navigation.deleteSuccess'))
    loadData()
  } catch {
    message.error(t('navigation.deleteFailed'))
  }
}
</script>
